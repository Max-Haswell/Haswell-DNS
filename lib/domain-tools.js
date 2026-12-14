'use strict';

const crypto = require('node:crypto');
const dgram = require('node:dgram');
const dns = require('node:dns').promises;
const net = require('node:net');
const { execFile } = require('node:child_process');
const { domainToASCII } = require('node:url');
const { DNS_RECORD_TYPES, frameDnsTcpQuery, makeDnsQuery, parseDnsMessage } = require('./dns-wire');

const DOH_RESOLVERS = Object.freeze({
  cloudflare: { name: 'Cloudflare', endpoint: 'https://cloudflare-dns.com/dns-query' },
  google: { name: 'Google', endpoint: 'https://dns.google/resolve' },
});
const ROOT_HINTS = Object.freeze([
  { name: 'a.root-servers.net', address: '198.41.0.4' },
  { name: 'b.root-servers.net', address: '170.247.170.2' },
]);
const AUDIT_RECORD_TYPES = ['A', 'AAAA', 'NS', 'SOA', 'MX', 'TXT', 'CAA', 'DS', 'DNSKEY', 'TLSA'];
const SNAPSHOT_TYPES = ['A', 'AAAA', 'MX', 'NS', 'CAA'];
const MAX_AUDIT_TIMEOUT_MS = 6000;
const MAX_AXFR_BYTES = 2_000_000;
const MAX_AXFR_RECORDS = 1000;
const MAX_AXFR_DURATION_MS = 8000;
const MAX_DNSSEC_CHAIN_ZONES = 16;

function normalizeDomain(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('INVALID_DOMAIN');
  const raw = value.trim().replace(/\.$/, '');
  const ascii = domainToASCII(raw);
  if (!ascii || ascii.length > 253 || net.isIP(ascii)) throw new Error('INVALID_DOMAIN');
  const labels = ascii.split('.');
  if (labels.length < 2 || labels.some((label) => label.length < 1 || label.length > 63
    || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) throw new Error('INVALID_DOMAIN');
  return ascii.toLowerCase();
}

function normalizeDnsHostname(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const raw = value.trim().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const ip = net.isIP(raw.split('%')[0]);
  if (ip) return raw;
  const ascii = domainToASCII(raw);
  if (!ascii || ascii.length > 253 || ascii.split('.').some((label) => label.length < 1 || label.length > 63
    || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) throw new Error('INVALID_HOSTNAME');
  return ascii.toLowerCase();
}

function normalizeSelector(value) {
  const selector = String(value || 'default').trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,63}$/.test(selector)) throw new Error('INVALID_DKIM_SELECTOR');
  return selector;
}

function withTimeout(promise, timeoutMs, code = 'TIMEOUT') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(code), { code })), timeoutMs);
      timer.unref?.();
    }),
  ]).finally(() => clearTimeout(timer));
}

function normalizeDohResponse(raw, name, type, elapsedMs) {
  const normalizeRecords = (records) => (Array.isArray(records) ? records : []).slice(0, 100).map((record) => ({
    name: String(record.name || name).replace(/\.$/, '').toLowerCase(),
    type: Number.isInteger(record.type) ? (Object.keys(DNS_RECORD_TYPES).find((key) => DNS_RECORD_TYPES[key] === record.type) || `TYPE${record.type}`) : String(record.type || type).toUpperCase(),
    typeCode: Number.isInteger(record.type) ? record.type : (DNS_RECORD_TYPES[String(record.type || type).toUpperCase()] || null),
    ttl: Number.isFinite(Number(record.TTL ?? record.ttl)) ? Number(record.TTL ?? record.ttl) : null,
    data: String(record.data ?? ''),
  }));
  return {
    name,
    type,
    status: Number.isInteger(raw?.Status) ? raw.Status : null,
    rcodeName: Number.isInteger(raw?.Status) ? ({ 0: 'NOERROR', 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 4: 'NOTIMP', 5: 'REFUSED' }[raw.Status] || `RCODE_${raw.Status}`) : null,
    truncated: Boolean(raw?.TC),
    authenticatedData: Boolean(raw?.AD),
    checkingDisabled: Boolean(raw?.CD),
    elapsedMs,
    answers: normalizeRecords(raw?.Answer),
    authority: normalizeRecords(raw?.Authority),
    additional: normalizeRecords(raw?.Additional),
    comment: typeof raw?.Comment === 'string' ? raw.Comment.slice(0, 500) : null,
  };
}

async function queryDohJson(name, type, options = {}) {
  const resolver = DOH_RESOLVERS[options.resolver || 'cloudflare'];
  if (!resolver) throw new Error('UNSUPPORTED_DOH_RESOLVER');
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = Math.min(MAX_AUDIT_TIMEOUT_MS, Math.max(500, Number(options.timeoutMs) || 2500));
  const url = new URL(resolver.endpoint);
  url.searchParams.set('name', name);
  url.searchParams.set('type', type);
  url.searchParams.set('do', options.dnssec ? '1' : '0');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  const startedAt = Date.now();
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/dns-json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw Object.assign(new Error(`DOH_HTTP_${response.status}`), { code: `DOH_HTTP_${response.status}` });
    const raw = await response.json();
    return normalizeDohResponse(raw, name, type, Math.max(0, Date.now() - startedAt));
  } catch (error) {
    if (controller.signal.aborted) throw Object.assign(new Error('DOH_TIMEOUT'), { code: 'DOH_TIMEOUT' });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function createDohContext(options = {}) {
  const cache = new Map();
  const query = (name, type, queryOptions = {}) => {
    const resolver = queryOptions.resolver || options.resolver || 'cloudflare';
    const dnssec = Boolean(queryOptions.dnssec);
    const key = `${resolver}|${name.toLowerCase()}|${String(type).toUpperCase()}|${dnssec}`;
    if (queryOptions.noCache) return queryDohJson(name, type, {
      resolver,
      dnssec,
      timeoutMs: queryOptions.timeoutMs || options.timeoutMs,
      fetchImpl: options.fetchImpl,
    }).catch((error) => ({
      name, type, status: null, rcodeName: null, truncated: false, authenticatedData: false,
      elapsedMs: null, answers: [], authority: [], additional: [], errorCode: error.code || 'DOH_ERROR', error: error.message,
    }));
    if (!cache.has(key)) {
      cache.set(key, queryDohJson(name, type, {
        resolver,
        dnssec,
        timeoutMs: queryOptions.timeoutMs || options.timeoutMs,
        fetchImpl: options.fetchImpl,
      }).catch((error) => ({
        name, type, status: null, rcodeName: null, truncated: false, authenticatedData: false,
        elapsedMs: null, answers: [], authority: [], additional: [], errorCode: error.code || 'DOH_ERROR', error: error.message,
      })));
    }
    return cache.get(key);
  };
  return { query, cache };
}

function suffixesFor(domain) {
  const labels = String(domain).split('.');
  return labels.map((_, index) => labels.slice(index).join('.')).reverse();
}

function normalizeIpList(values) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value).split('%')[0]).filter((value) => net.isIP(value)))].slice(0, 8);
}

async function rawUdpQuery(serverAddress, name, type, options = {}) {
  const address = String(serverAddress || '').split('%')[0];
  const family = net.isIP(address);
  if (!family) throw Object.assign(new Error('INVALID_DNS_SERVER'), { code: 'INVALID_DNS_SERVER' });
  const timeoutMs = Math.max(200, Math.min(5000, Number(options.timeoutMs) || 1500));
  const query = makeDnsQuery(name, type, {
    recursionDesired: options.recursionDesired !== false,
    dnssec: Boolean(options.dnssec),
  });
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket(family === 6 ? 'udp6' : 'udp4');
    let finished = false;
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve(result);
    };
    const timer = setTimeout(() => finish(Object.assign(new Error('DNS_QUERY_TIMEOUT'), { code: 'DNS_QUERY_TIMEOUT' })), timeoutMs);
    timer.unref?.();
    socket.once('error', (error) => finish(error));
    socket.on('message', (message) => {
      const parsed = parseDnsMessage(message);
      if (!parsed || parsed.id !== query.id || !parsed.response) return;
      const question = parsed.questions[0];
      if (!question || question.name.toLowerCase() !== query.name.toLowerCase()
        || question.typeCode !== query.type || question.class !== 1) return;
      finish(null, parsed);
    });
    try {
      socket.connect(53, address, () => socket.send(query.packet, (error) => error && finish(error)));
    } catch (error) { finish(error); }
  });
}

async function resolveNsAddresses(nameserver, lookupImpl = dns.lookup) {
  const ips = [];
  try {
    const records = await withTimeout(lookupImpl(nameserver, { all: true, verbatim: true }), 2500, 'NS_LOOKUP_TIMEOUT');
    for (const record of records || []) if (net.isIP(String(record.address || '').split('%')[0])) ips.push(record.address);
  } catch { /* A name without glue may still be unresolved from the local network. */ }
  return normalizeIpList(ips);
}

async function traceDelegation(domain, context, dependencies = {}) {
  const rawQuery = dependencies.rawQueryImpl || rawUdpQuery;
  const lookupImpl = dependencies.lookupImpl || dns.lookup;
  const recordType = String(dependencies.recordType || 'A').toUpperCase();
  const steps = [];
  let parentServers = ROOT_HINTS.map((server) => ({ ...server }));
  let finalNameservers = [];
  let source = 'direct-authoritative-queries';
  let zones = suffixesFor(domain);
  const truncated = zones.length > 10;
  if (truncated) zones = [...zones.slice(0, 9), domain];
  let recursiveResponse = null;
  try { recursiveResponse = await context.query(domain, recordType); } catch { /* The iterative trace remains useful without the recursive comparison. */ }
  steps.push({
    level: 'recursive', zone: domain, queriedFrom: 'Cloudflare DoH recursive resolver',
    responseCode: recursiveResponse?.rcodeName || null,
    answers: (recursiveResponse?.answers || []).filter((record) => record.type === recordType).slice(0, 12),
    source: 'recursive-doh',
  });
  steps.push({ level: 'root', zone: '.', queriedFrom: 'root hints', responseCode: null, nameservers: ROOT_HINTS.map((server) => ({ name: server.name, addresses: [server.address] })), source: 'root-hints' });

  for (const [index, zone] of zones.entries()) {
    let response = null;
    let responseError = null;
    let queriedFrom = [];
    let nsRecords = [];
    for (const queryServer of parentServers.slice(0, 2)) {
      queriedFrom.push(queryServer.name);
      try {
        response = await rawQuery(queryServer.address, zone, 'NS', { recursionDesired: false, timeoutMs: 1200 });
        nsRecords = [...(response?.authority || []), ...(response?.answer || [])]
          .filter((record) => record.type === 'NS' && String(record.name || '').replace(/\.$/, '').toLowerCase() === zone.toLowerCase());
        if (nsRecords.length) break;
        if (response?.response && response.rcode !== 0) responseError = response.rcodeName || 'DNS_ERROR';
      } catch (error) {
        responseError = error.code || error.message || 'DNS_QUERY_FAILED';
      }
    }
    let fallbackUsed = false;
    if (!nsRecords.length) {
      const recursive = await context.query(zone, 'NS');
      nsRecords = [...recursive.answers, ...recursive.authority]
        .filter((record) => record.type === 'NS' && String(record.name || '').replace(/\.$/, '').toLowerCase() === zone.toLowerCase());
      fallbackUsed = nsRecords.length > 0;
      if (fallbackUsed) source = 'recursive-doh-fallback';
      if (!response && recursive.errorCode) responseError ||= recursive.errorCode;
    }
    const nsNames = [...new Set(nsRecords.map((record) => String(record.data || '').replace(/\.$/, '').toLowerCase()).filter(Boolean))].slice(0, 8);
    const glue = [...(response?.additional || [])].filter((record) => ['A', 'AAAA'].includes(record.type));
    const servers = [];
    for (const name of nsNames) {
      const addresses = normalizeIpList(glue.filter((record) => String(record.name || '').replace(/\.$/, '').toLowerCase() === name).map((record) => record.data));
      const resolved = addresses.length ? addresses : await resolveNsAddresses(name, lookupImpl);
      servers.push({ name, addresses: resolved });
    }
    const level = index === 0 ? 'tld' : (index === zones.length - 1 ? 'authoritative' : 'parent-delegation');
    const delegated = servers.length > 0;
    steps.push({
      level,
      zone,
      queriedFrom: [...new Set(queriedFrom)].join(', ') || 'recursive DoH fallback',
      responseCode: response?.rcodeName || null,
      authoritative: Boolean(response?.authoritative),
      delegated,
      nameservers: delegated ? servers : finalNameservers,
      errorCode: delegated ? null : responseError || 'NO_NEW_DELEGATION',
      source: fallbackUsed ? 'recursive-doh-fallback' : (response ? 'direct-dns' : 'recursive-doh-fallback'),
    });
    if (delegated) {
      const referred = servers.flatMap((server) => server.addresses.map((address) => ({ name: server.name, address })));
      finalNameservers = servers;
      if (referred.length) parentServers = referred;
    }
  }

  const authoritativeAnswers = [];
  const authoritativeIps = finalNameservers.flatMap((server) => (server.addresses.length ? server.addresses : []));
  for (const nameserver of authoritativeIps.slice(0, 4)) {
    try {
      const answer = await rawQuery(nameserver, domain, recordType, { recursionDesired: false, dnssec: true, timeoutMs: 1500 });
      authoritativeAnswers.push({
        serverAddress: nameserver,
        rcode: answer.rcodeName,
        authoritative: Boolean(answer.authoritative),
        answers: (answer.answer || []).filter((record) => record.class === 1 && (record.type === recordType || record.type === 'CNAME'))
          .slice(0, 20).map(({ name, type, ttl, data }) => ({ name, type, ttl, data })),
        errorCode: null,
      });
    } catch (error) {
      authoritativeAnswers.push({ serverAddress: nameserver, rcode: null, authoritative: false, answers: [], errorCode: error.code || 'AUTHORITATIVE_QUERY_FAILED' });
    }
  }
  return {
    domain,
    recordType,
    method: source,
    truncated,
    note: 'The first step is a recursive DoH view, followed by direct root/delegation queries and a final query to the discovered authoritative servers. DoH fallbacks are recursive views, not packet-level referrals.',
    steps,
    finalNameservers,
    authoritativeAnswers,
  };
}

async function inspectDnssecChain(domain, context) {
  const allZones = ['.', ...suffixesFor(domain)];
  const truncated = allZones.length > MAX_DNSSEC_CHAIN_ZONES;
  const zones = truncated
    ? [...allZones.slice(0, MAX_DNSSEC_CHAIN_ZONES - 1), allZones.at(-1)]
    : allZones;
  const raw = await Promise.all(zones.map(async (zone, index) => {
    const [ds, dnskey] = await Promise.all([
      index === 0 ? Promise.resolve({ answers: [], authority: [], status: 0, rcodeName: 'NOT-APPLICABLE', authenticatedData: true })
        : context.query(zone, 'DS', { dnssec: true }),
      context.query(zone, 'DNSKEY', { dnssec: true }),
    ]);
    return {
      zone,
      ds: ds.answers.filter((record) => record.type === 'DS'),
      dnskey: dnskey.answers.filter((record) => record.type === 'DNSKEY'),
      dsRrsig: [...ds.answers, ...ds.authority].filter((record) => record.type === 'RRSIG'),
      dnskeyRrsig: [...dnskey.answers, ...dnskey.authority].filter((record) => record.type === 'RRSIG'),
      dsRcode: ds.rcodeName || null,
      dnskeyRcode: dnskey.rcodeName || null,
      dsErrorCode: ds.errorCode || null,
      dnskeyErrorCode: dnskey.errorCode || null,
      dsAuthenticatedData: index === 0 ? true : Boolean(ds.authenticatedData),
      dnskeyAuthenticatedData: Boolean(dnskey.authenticatedData),
    };
  }));
  let failurePoint = null;
  let secureChainIntact = true;
  const chain = raw.map((item, index) => {
    let status = 'secure';
    let issue = null;
    const hasDs = item.ds.length > 0;
    const zoneError = item.dsErrorCode || item.dnskeyErrorCode
      || (item.dnskeyRcode && !['NOERROR', 'NOT-APPLICABLE'].includes(item.dnskeyRcode))
      || (index > 0 && item.dsRcode && !['NOERROR', 'NOT-APPLICABLE'].includes(item.dsRcode));
    if (zoneError) {
      status = 'query-error';
      issue = item.dsErrorCode || item.dnskeyErrorCode || item.dnskeyRcode || item.dsRcode;
      secureChainIntact = false;
    } else if (index > 0 && !hasDs) {
      status = 'unsigned-delegation';
      issue = 'No DS record exists at the parent for this zone.';
      secureChainIntact = false;
    } else if (!item.dnskey.length) {
      status = 'dnskey-missing';
      issue = 'The zone returned no DNSKEY records.';
      secureChainIntact = false;
    } else if (!item.dnskeyAuthenticatedData || !item.dsAuthenticatedData) {
      status = 'validation-not-confirmed';
      issue = 'The recursive resolver did not set AD on the DS/DNSKEY response.';
      secureChainIntact = false;
    }
    if (!failurePoint && ['query-error', 'dnskey-missing', 'validation-not-confirmed'].includes(status)) {
      failurePoint = { zone: item.zone, index, status, reason: issue };
    }
    return { ...item, authenticatedData: item.dsAuthenticatedData && item.dnskeyAuthenticatedData, status, issue };
  });
  const unsignedDelegationSeen = chain.some((item) => item.status === 'unsigned-delegation');
  if (!failurePoint && unsignedDelegationSeen) {
    const item = chain.find((entry) => entry.status === 'unsigned-delegation');
    failurePoint = { zone: item.zone, index: chain.indexOf(item), status: item.status, reason: item.issue };
  }
  return {
    chain,
    failurePoint,
    truncated,
    secureChainIntact: secureChainIntact && !truncated,
    dnssecValidatedByResolver: secureChainIntact && !truncated && chain.every((item) => item.authenticatedData),
    unsignedDelegationSeen,
    note: truncated
      ? 'The DNSSEC chain was shortened to bound resolver queries. Unchecked intermediate zones prevent a full-chain confirmation; the AD bit is the recursive resolver’s validation signal and signatures are not independently re-verified by this app.'
      : 'The AD bit is the recursive resolver’s validation signal. The chain is displayed from the root to the requested zone; signatures are not independently re-verified by this app.',
  };
}

function classifyEcsDebug(txtRecords) {
  const text = (Array.isArray(txtRecords) ? txtRecords.flat(Infinity) : []).map(String).join(' | ').slice(0, 1000);
  const match = text.match(/(?:edns0-client-subnet|client subnet|ecs)[^0-9a-f]*(\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}|[0-9a-f:]+\/\d{1,3})/i);
  const candidate = match?.[1] || null;
  const [address, prefixText] = candidate ? candidate.split('/', 2) : [];
  const family = address ? net.isIP(address) : 0;
  const prefix = Number(prefixText);
  const valid = family > 0 && Number.isInteger(prefix) && prefix >= 0 && prefix <= (family === 4 ? 32 : 128);
  const subnet = valid ? candidate : null;
  return {
    status: subnet ? 'subnet-reported' : (text ? 'not-reported-by-probe' : 'inconclusive'),
    clientSubnet: subnet,
    rawText: text,
    locationInference: subnet ? 'subnet-may-reveal-network-region' : 'not-observed',
    note: subnet ? 'The debug resolver returned a client-subnet value. It may be a resolver-to-authoritative hint, not necessarily the full client address; this app does not geolocate it.' : 'This probe did not expose ECS. Absence here does not prove that no resolver sends ECS to other authoritative servers.',
  };
}

async function inspectEcsLeak(systemResolver = dns, timeoutMs = 2500) {
  try {
    const records = await withTimeout(systemResolver.resolveTxt('whoami.cloudflare'), timeoutMs, 'ECS_PROBE_TIMEOUT');
    return classifyEcsDebug(records);
  } catch (error) {
    return { status: 'inconclusive', clientSubnet: null, rawText: '', errorCode: error.code || 'ECS_PROBE_FAILED', note: 'The public ECS diagnostic name did not return a usable response.' };
  }
}

function runCommand(command, args, options = {}, execFileImpl = execFile) {
  return new Promise((resolve) => {
    execFileImpl(command, args, {
      timeout: options.timeoutMs || 4500,
      windowsHide: true,
      maxBuffer: options.maxBuffer || 32 * 1024,
      encoding: 'utf8',
    }, (error, stdout = '', stderr = '') => resolve({ error, stdout: String(stdout).slice(0, 20_000), stderr: String(stderr).slice(0, 4000) }));
  });
}

async function inspectQuicTransports(options = {}) {
  const execFileImpl = options.execFileImpl || execFile;
  const doqHost = normalizeDnsHostname(options.doqHost || '1.1.1.1');
  const binary = process.platform === 'win32' ? 'kdig.exe' : 'kdig';
  const curlBinary = process.platform === 'win32' ? 'curl.exe' : 'curl';
  const [kdigVersion, curlVersion] = await Promise.all([
    runCommand(binary, ['-V'], { timeoutMs: 1200 }, execFileImpl),
    runCommand(curlBinary, ['--version'], { timeoutMs: 1200 }, execFileImpl),
  ]);
  const kdigAvailable = !kdigVersion.error;
  const kdigSupportsQuic = kdigAvailable && /(?:\+|\b)quic\b/i.test(`${kdigVersion.stdout} ${kdigVersion.stderr}`);
  const curlHasHttp3 = !curlVersion.error && /\bHTTP3\b/i.test(curlVersion.stdout);
  let doq = { supported: kdigSupportsQuic, tested: false, reachable: false, protocol: 'DNS-over-QUIC' };
  if (kdigSupportsQuic) {
    const result = await runCommand(binary, ['+quic', `@${doqHost}`, 'example.com.', 'A', '+time=3', '+retry=0'], { timeoutMs: 4500 }, execFileImpl);
    const output = `${result.stdout}\n${result.stderr}`;
    doq = {
      supported: true,
      tested: true,
      reachable: !result.error && /status:\s*NOERROR/i.test(output),
      host: doqHost,
      errorCode: result.error?.code || null,
      output: output.trim().slice(0, 500) || null,
      protocol: 'DNS-over-QUIC',
    };
  } else {
    doq.reason = kdigAvailable
      ? 'The installed kdig does not advertise QUIC support.'
      : 'Kdig with QUIC support is not installed; the app does not bundle a QUIC runtime.';
  }
  let dohHttp3 = { supported: curlHasHttp3, tested: false, reachable: false, protocol: 'DoH over HTTP/3' };
  if (curlHasHttp3) {
    const url = 'https://cloudflare-dns.com/dns-query?name=example.com&type=A';
    const result = await runCommand(curlBinary, [
      '--http3-only', '--silent', '--show-error', '--max-time', '4', '--header', 'Accept: application/dns-json',
      '--write-out', '\nDNS_PULSE_HTTP_VERSION=%{http_version}', url,
    ], { timeoutMs: 5000 }, execFileImpl);
    const version = result.stdout.match(/DNS_PULSE_HTTP_VERSION=([^\s]+)/)?.[1] || null;
    const responseBody = result.stdout.split(/\nDNS_PULSE_HTTP_VERSION=/)[0];
    let validDnsJson = false;
    try { validDnsJson = Number.isInteger(JSON.parse(responseBody)?.Status); } catch { /* A transport failure may leave no JSON body. */ }
    dohHttp3 = {
      supported: true,
      tested: true,
      reachable: !result.error && /^3(?:\.0)?$/.test(version || '') && validDnsJson,
      httpVersion: version,
      dnsJsonResponse: validDnsJson,
      errorCode: result.error?.code || null,
      protocol: 'DoH over HTTP/3',
    };
  } else {
    dohHttp3.reason = 'The installed curl does not advertise HTTP/3 support.';
  }
  return { doq, dohHttp3 };
}

async function inspectBootstrap(hostValue, systemDnsServers = [], options = {}) {
  let hostname;
  try { hostname = normalizeDnsHostname(hostValue || 'cloudflare-dns.com'); } catch (error) {
    return { hostname: null, resolvedAddresses: [], status: 'invalid-host', possibleLoop: false, errorCode: error.message };
  }
  if (net.isIP(hostname)) return { hostname, resolvedAddresses: [hostname], status: 'ip-literal', possibleLoop: false, note: 'An IP literal avoids a hostname bootstrap lookup.' };
  const lookupImpl = options.lookupImpl || dns.lookup;
  try {
    const records = await withTimeout(lookupImpl(hostname, { all: true, verbatim: true }), 3000, 'BOOTSTRAP_LOOKUP_TIMEOUT');
    const addresses = normalizeIpList((records || []).map((record) => record.address));
    const resolverIps = normalizeIpList(systemDnsServers);
    const overlaps = addresses.filter((address) => resolverIps.includes(address));
    return {
      hostname,
      resolvedAddresses: addresses,
      status: addresses.length ? 'resolved-by-system-dns' : 'no-addresses',
      possibleLoop: overlaps.length > 0,
      matchingSystemDnsAddresses: overlaps,
      note: overlaps.length
        ? 'The endpoint address overlaps a configured system DNS address; this can indicate a bootstrap dependency, but does not prove a resolver loop.'
        : 'The host resolves through the system resolver. This check cannot inspect a browser or OS-specific DoH bootstrap cache.',
    };
  } catch (error) {
    return { hostname, resolvedAddresses: [], status: 'lookup-failed', possibleLoop: true, errorCode: error.code || 'BOOTSTRAP_LOOKUP_FAILED', note: 'A hostname-based encrypted DNS endpoint cannot be reached unless a separate bootstrap address is available.' };
  }
}

function systemResolve(systemResolver, type, name) {
  const method = ({ A: 'resolve4', AAAA: 'resolve6', NS: 'resolveNs', CNAME: 'resolveCname', MX: 'resolveMx', TXT: 'resolveTxt', SOA: 'resolveSoa', CAA: 'resolveCaa', SRV: 'resolveSrv' })[type];
  if (!method || typeof systemResolver[method] !== 'function') return Promise.reject(Object.assign(new Error('SYSTEM_QUERY_UNSUPPORTED'), { code: 'SYSTEM_QUERY_UNSUPPORTED' }));
  return systemResolver[method](name);
}

function flattenSystemRecords(type, data) {
  if (type === 'TXT') return (data || []).map((entry) => Array.isArray(entry) ? entry.join('') : String(entry));
  if (type === 'MX') return (data || []).map((entry) => `${entry.priority} ${entry.exchange}`);
  if (type === 'SOA') return data ? [`${data.nsname} ${data.hostmaster} ${data.serial} ${data.refresh} ${data.retry} ${data.expire} ${data.minttl}`] : [];
  if (type === 'CAA') return (data || []).map((entry) => `${entry.critical} ${entry.issue || entry.issuewild || entry.iodef || ''}`);
  if (type === 'SRV') return (data || []).map((entry) => `${entry.priority} ${entry.weight} ${entry.port} ${entry.name}`);
  return (Array.isArray(data) ? data : data ? [data] : []).map((entry) => String(entry).replace(/\.$/, '').toLowerCase());
}

function decodeNat64Address(address, prefixLength) {
  if (!address || !String(address).includes(':')) return null;
  const expanded = (() => {
    const halves = String(address).split('::');
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
    const zeros = halves.length > 1 ? 8 - left.length - right.length : 0;
    const all = [...left, ...Array(Math.max(0, zeros)).fill('0'), ...right];
    return all.length === 8 && all.every((item) => /^[0-9a-f]{1,4}$/i.test(item))
      ? all.map((item) => Number.parseInt(item, 16))
      : null;
  })();
  if (!expanded) return null;
  const bytes = expanded.flatMap((group) => [group >> 8, group & 0xff]);
  const prefixBytes = prefixLength / 8;
  let embedded;
  if (prefixLength === 96) embedded = bytes.slice(12, 16);
  else {
    if (bytes[8] !== 0) return null;
    const beforeU = 8 - prefixBytes;
    const ipv4End = 9 + 4 - beforeU;
    if (bytes.slice(ipv4End).some((byte) => byte !== 0)) return null;
    embedded = [...bytes.slice(prefixBytes, 8), ...bytes.slice(9, ipv4End)];
  }
  if (embedded.length !== 4) return null;
  const ipv4 = embedded.join('.');
  if (!['192.0.0.170', '192.0.0.171'].includes(ipv4)) return null;
  return { ipv4, prefix: bytes.slice(0, prefixBytes).map((byte) => byte.toString(16).padStart(2, '0')).join(''), prefixLength };
}

async function inspectNat64(systemResolver = dns, timeoutMs = 2500) {
  const [aaaaResult, ipv4Result] = await Promise.allSettled([
    withTimeout(systemResolve(systemResolver, 'AAAA', 'ipv4only.arpa'), timeoutMs, 'NAT64_AAAA_TIMEOUT'),
    withTimeout(systemResolve(systemResolver, 'A', 'ipv4only.arpa'), timeoutMs, 'NAT64_A_TIMEOUT'),
  ]);
  const answers = aaaaResult.status === 'fulfilled'
    ? flattenSystemRecords('AAAA', aaaaResult.value).slice(0, 8)
    : [];
  const aAnswers = ipv4Result.status === 'fulfilled'
    ? flattenSystemRecords('A', ipv4Result.value).slice(0, 8)
    : [];
  const candidates = [32, 40, 48, 56, 64, 96].flatMap((prefixLength) => answers
    .map((address) => decodeNat64Address(address, prefixLength)).filter(Boolean));
  const pairs = new Map();
  for (const item of candidates) {
    const pair = pairs.get(`${item.prefixLength}:${item.prefix}`) || new Set();
    pair.add(item.ipv4);
    pairs.set(`${item.prefixLength}:${item.prefix}`, pair);
  }
  const detected = [...pairs.entries()].find(([, values]) => values.has('192.0.0.170') && values.has('192.0.0.171'));
  const [prefixLengthText, prefixHex] = detected?.[0]?.split(':') || [];
  const standardPrefix = prefixLengthText === '96' && prefixHex === '0064ff9b0000000000000000';
  const ipv4OnlyAaaaSynthesized = Boolean(detected
    && aAnswers.includes('192.0.0.170') && aAnswers.includes('192.0.0.171'));
  const errorCode = aaaaResult.status === 'rejected'
    ? (aaaaResult.reason?.code || 'NAT64_AAAA_PROBE_FAILED')
    : null;
  return {
    tested: true,
    answers,
    aAnswers,
    detected: Boolean(detected),
    prefix: standardPrefix ? '64:ff9b::/96' : (detected ? `RFC 6052 prefix ${prefixHex}/${prefixLengthText}` : null),
    prefixLength: detected ? Number(prefixLengthText) : null,
    embeddedIpv4: detected ? ['192.0.0.170', '192.0.0.171'] : [],
    ipv4OnlyAaaaSynthesized,
    status: detected ? 'nat64-detected' : (answers.length ? 'inconclusive' : (errorCode ? 'inconclusive' : 'not-detected')),
    errorCode,
    note: 'Queries ipv4only.arpa for A and AAAA. A matching RFC 7050 pair indicates DNS64 synthesis; a missing reply can also be caused by filtering.',
  };
}

function isNonPublicDnsAddress(address) {
  const value = String(address || '').split('%')[0].toLowerCase();
  const family = net.isIP(value);
  if (family === 4) {
    const [a, b, c] = value.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0 && (c === 0 || c === 2))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113);
  }
  if (family === 6) return value === '::' || value === '::1'
    || /^f[cd]/i.test(value) || /^fe[89ab]/i.test(value)
    || /^::ffff:(?:10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(value);
  return false;
}

async function queryResolverAddress(address, domain, type, rawQuery) {
  try {
    const response = await rawQuery(address, domain, type, { recursionDesired: true, timeoutMs: 1500 });
    const answered = response.response && !response.truncated && [0, 3].includes(response.rcode);
    return {
      answers: answered ? response.answer.filter((record) => record.class === 1 && (record.type === type || record.type === 'CNAME')).map((record) => record.data).filter(Boolean).sort() : [],
      rcode: response.rcodeName || null,
      errorCode: answered ? null : (response.rcodeName || 'NO_VALID_RESPONSE'),
    };
  } catch (error) {
    return { answers: [], rcode: null, errorCode: error.code || 'DNS_QUERY_FAILED' };
  }
}

async function compareResolverViews(domain, context, systemResolver = dns, options = {}) {
  const types = ['A', 'AAAA'];
  const rawQuery = options.rawQueryImpl || rawUdpQuery;
  const readSystem = () => Promise.all(types.map(async (type) => {
    try { return [type, flattenSystemRecords(type, await systemResolve(systemResolver, type, domain)).sort()]; }
    catch (error) { return [type, { errorCode: error.code || 'SYSTEM_DNS_ERROR' }]; }
  }));
  const readDoh = (resolver) => Promise.all(types.map(async (type) => {
    const response = await context.query(domain, type, { resolver });
    const failed = response.errorCode || !['NOERROR', 'NXDOMAIN'].includes(response.rcodeName);
    return [type, failed ? { errorCode: response.errorCode || response.rcodeName || 'DNS_QUERY_FAILED' }
      : response.answers.filter((answer) => answer.type === type).map((answer) => answer.data).sort()];
  }));
  const readDirect = (address) => Promise.all(types.map(async (type) => [type, await queryResolverAddress(address, domain, type, rawQuery)]));
  const configured = normalizeIpList(options.systemDnsServers || []);
  const lanAddresses = normalizeIpList(options.lanResolvers || []).slice(0, 4);
  const vpnAddresses = normalizeIpList(options.vpnResolvers || []).slice(0, 4);
  const [systemItems, cloudflareItems, googleItems, configuredViews, lanViews, vpnViews] = await Promise.all([
    readSystem(),
    readDoh('cloudflare'),
    readDoh('google'),
    Promise.all(configured.slice(0, 8).map(async (address) => [address, await readDirect(address)])),
    Promise.all(lanAddresses.map(async (address) => [address, await readDirect(address)])),
    Promise.all(vpnAddresses.map(async (address) => [address, await readDirect(address)])),
  ]);
  const toObject = (items) => Object.fromEntries(items);
  const views = {
    system: toObject(systemItems),
    configured: Object.fromEntries(configuredViews.map(([address, items]) => [address, toObject(items)])),
    lan: Object.fromEntries(lanViews.map(([address, items]) => [address, toObject(items)])),
    vpn: Object.fromEntries(vpnViews.map(([address, items]) => [address, toObject(items)])),
    cloudflare: toObject(cloudflareItems),
    google: toObject(googleItems),
  };
  const listFor = (view, type) => {
    const value = view?.[type];
    if (Array.isArray(value)) return value;
    return value && !value.errorCode && Array.isArray(value.answers) ? value.answers : null;
  };
  const differs = (left, right, type) => {
    const leftValues = listFor(left, type);
    const rightValues = listFor(right, type);
    return leftValues && rightValues && JSON.stringify(leftValues) !== JSON.stringify(rightValues);
  };
  const publicDifferences = [];
  const localGroups = [
    { kind: 'system', records: views.system },
    ...Object.entries(views.configured).map(([address, records]) => ({ kind: 'configured', address, records })),
    ...Object.entries(views.lan).map(([address, records]) => ({ kind: 'lan', address, records })),
    ...Object.entries(views.vpn).map(([address, records]) => ({ kind: 'vpn', address, records })),
  ];
  for (const local of localGroups) for (const type of types) {
    const values = listFor(local.records, type);
    if (!values) continue;
    const cloudflare = listFor(views.cloudflare, type);
    const google = listFor(views.google, type);
    const differsFromCloudflare = cloudflare && JSON.stringify(values) !== JSON.stringify(cloudflare);
    const differsFromGoogle = google && JSON.stringify(values) !== JSON.stringify(google);
    const differsFromEveryAvailablePublic = cloudflare && google
      ? Boolean(differsFromCloudflare && differsFromGoogle)
      : Boolean(differsFromCloudflare || differsFromGoogle);
    if (differsFromEveryAvailablePublic) publicDifferences.push({ kind: local.kind, address: local.address || null, type });
  }
  const resolverDifferences = types.some((type) => differs(views.cloudflare, views.google, type));
  const allAnswerSets = [views.system, views.cloudflare, views.google, ...Object.values(views.configured), ...Object.values(views.lan), ...Object.values(views.vpn)];
  const nonPublicAddressAnswers = allAnswerSets.some((view) => types.some((type) => (listFor(view, type) || []).some(isNonPublicDnsAddress)));
  return {
    views,
    comparedResolvers: { configured, lan: lanAddresses, vpn: vpnAddresses, public: ['Cloudflare DoH', 'Google DoH'] },
    splitHorizon: {
      detected: publicDifferences.length > 0,
      possible: publicDifferences.length > 0,
      differences: publicDifferences,
      nonPublicAddressAnswers,
      note: 'Differences between configured, LAN/VPN and public resolvers can indicate split-horizon DNS, filtering, or CDN/geo selection; the result alone cannot distinguish these causes.',
    },
    geoSensitive: {
      possible: resolverDifferences,
      resolverAnswersDiffer: resolverDifferences,
      note: 'Different public resolvers selected different A/AAAA answers. This can reflect geo/CDN policy or resolver viewpoints and does not prove ECS use.',
    },
  };
}

async function queryAuthoritativeIp(address, zone, type, rawQuery = rawUdpQuery) {
  try {
    const response = await rawQuery(address, zone, type, { recursionDesired: false, dnssec: true, timeoutMs: 1500 });
    return {
      serverAddress: address,
      rcode: response.rcodeName,
      authoritative: Boolean(response.authoritative),
      answers: response.answer.filter((record) => record.class === 1).map(({ name, type: rrType, ttl, data }) => ({ name, type: rrType, ttl, data })),
      authority: response.authority.filter((record) => record.class === 1).map(({ name, type: rrType, ttl, data }) => ({ name, type: rrType, ttl, data })),
      errorCode: null,
    };
  } catch (error) {
    return { serverAddress: address, rcode: null, authoritative: false, answers: [], authority: [], errorCode: error.code || 'AUTHORITATIVE_QUERY_FAILED' };
  }
}

async function inspectAuthoritativeConsistency(domain, delegation, dependencies = {}) {
  const rawQuery = dependencies.rawQueryImpl || rawUdpQuery;
  const lookupImpl = dependencies.lookupImpl || dns.lookup;
  const candidates = (delegation?.finalNameservers || []).slice(0, 4);
  const results = [];
  for (const nameserver of candidates) {
    const knownAddresses = normalizeIpList(nameserver?.addresses || []);
    const addresses = knownAddresses.length ? knownAddresses : await resolveNsAddresses(nameserver?.name, lookupImpl);
    for (const address of addresses.slice(0, 2)) {
      const [nsResponse, soaResponse] = await Promise.all([
        queryAuthoritativeIp(address, domain, 'NS', rawQuery),
        queryAuthoritativeIp(address, domain, 'SOA', rawQuery),
      ]);
      results.push({ name: nameserver?.name || null, address, ns: nsResponse, soa: soaResponse });
    }
  }
  const nsSets = results.map((item) => item.ns.answers.filter((record) => record.type === 'NS')
    .map((record) => String(record.data || '').replace(/\.$/, '').toLowerCase()).filter(Boolean).sort()).filter((set) => set.length);
  const soaSerials = results.map((item) => {
    const soa = item.soa.answers.find((record) => record.type === 'SOA');
    return soa?.data?.split(/\s+/)[2] || null;
  }).filter(Boolean);
  const inconsistentNs = nsSets.length > 1 && nsSets.some((set) => JSON.stringify(set) !== JSON.stringify(nsSets[0]));
  const inconsistentSerial = soaSerials.length > 1 && new Set(soaSerials).size > 1;
  const lameDelegationSuspected = results.length > 0
    && results.some((item) => !item.ns.authoritative || !item.soa.authoritative || item.ns.errorCode || item.soa.errorCode);
  return {
    status: candidates.length ? (results.length ? 'tested' : 'no-authoritative-address') : 'no-delegation-data',
    nameservers: results,
    inconsistentNs,
    inconsistentSerial,
    lameDelegationSuspected,
    note: 'A missing AA flag or timeout can reflect ACLs/firewalls as well as a lame delegation; confirm before changing zone data.',
  };
}

async function inspectWildcard(domain, context) {
  const labels = Array.from({ length: 3 }, () => `dnspulse-${crypto.randomBytes(6).toString('hex')}.${domain}`);
  const probes = await Promise.all(labels.map(async (name) => {
    const [a, aaaa] = await Promise.all([context.query(name, 'A'), context.query(name, 'AAAA')]);
    const aRecords = a.answers.filter((record) => ['A', 'CNAME'].includes(record.type));
    const aaaaRecords = aaaa.answers.filter((record) => ['AAAA', 'CNAME'].includes(record.type));
    return {
      name,
      a: aRecords.filter((record) => record.type === 'A').map((record) => record.data).sort(),
      aaaa: aaaaRecords.filter((record) => record.type === 'AAAA').map((record) => record.data).sort(),
      cname: [...aRecords, ...aaaaRecords].find((record) => record.type === 'CNAME')?.data?.replace(/\.$/, '').toLowerCase() || null,
      rcode: a.rcodeName,
      aaaaRcode: aaaa.rcodeName,
      syntheticNxDomainEvidence: (a.rcodeName === 'NXDOMAIN' && aRecords.some((record) => record.type === 'A'))
        || (aaaa.rcodeName === 'NXDOMAIN' && aaaaRecords.some((record) => record.type === 'AAAA')),
    };
  }));
  const signatures = probes.map((probe) => JSON.stringify([probe.a, probe.aaaa, probe.cname]));
  const allPositive = probes.every((probe) => (probe.rcode === 'NOERROR' || (probe.rcode === 'NXDOMAIN' && probe.cname))
    && (probe.a.length || probe.aaaa.length || probe.cname));
  const samePositiveAnswer = signatures.length > 1 && signatures.every((signature) => signature === signatures[0]);
  const wildcardLikely = allPositive && samePositiveAnswer;
  const invalidName = `dnspulse-${crypto.randomBytes(6).toString('hex')}.invalid`;
  const invalidReference = await context.query(invalidName, 'A');
  const invalidAnswers = invalidReference.answers.filter((record) => ['A', 'CNAME'].includes(record.type));
  const syntheticNxdomainSuspected = probes.some((probe) => probe.syntheticNxDomainEvidence)
    || (invalidReference.rcodeName !== 'NXDOMAIN' && invalidAnswers.length > 0);
  return {
    probes,
    nxdomainReference: { name: invalidName, rcode: invalidReference.rcodeName || null, answers: invalidAnswers.map((record) => record.data) },
    wildcardLikely,
    syntheticNxdomainSuspected,
    status: syntheticNxdomainSuspected ? 'synthetic-nxdomain-suspected' : (wildcardLikely ? 'wildcard-like-answer' : 'no-wildcard-evidence'),
    note: 'Unique random labels are compared with a reserved .invalid reference. Identical wildcard answers or positive data for .invalid can indicate wildcard DNS or synthetic NXDOMAIN handling; resolvers and filtering can still produce similar results.',
  };
}

async function traceCnameChain(domain, context, maximumDepth = 12) {
  const depthLimit = Math.max(1, Math.min(20, Number.isInteger(maximumDepth) ? maximumDepth : 12));
  const chain = [];
  const visited = new Map();
  let current = domain;
  let loopDetected = false;
  let loopStartIndex = null;
  let failure = null;
  for (let depth = 0; depth < depthLimit; depth += 1) {
    const key = current.toLowerCase();
    if (visited.has(key)) {
      loopDetected = true;
      loopStartIndex = visited.get(key);
      break;
    }
    visited.set(key, chain.length);
    let response;
    try { response = await context.query(current, 'CNAME'); }
    catch (error) {
      failure = { name: current, errorCode: error.code || 'CNAME_QUERY_FAILED' };
      chain.push({ name: current, cname: null, status: failure.errorCode, ttl: null });
      break;
    }
    const cname = response.answers.find((record) => record.type === 'CNAME');
    if (!cname) {
      chain.push({ name: current, cname: null, status: response.rcodeName || response.errorCode || 'unknown', errorCode: response.errorCode || null, ttl: null });
      break;
    }
    const target = String(cname.data || '').replace(/\.$/, '').toLowerCase();
    chain.push({ name: current, cname: target || null, status: response.rcodeName || 'NOERROR', ttl: cname.ttl });
    if (!target) { failure = { name: current, errorCode: 'INVALID_CNAME_TARGET' }; break; }
    current = target;
  }
  if (!loopDetected && chain.length >= depthLimit && !failure) {
    const currentIndex = visited.get(current.toLowerCase());
    if (currentIndex !== undefined) {
      loopDetected = true;
      loopStartIndex = currentIndex;
    }
  }
  return { chain, loopDetected, loopStartIndex, truncated: !loopDetected && chain.length >= depthLimit, maximumDepth: depthLimit, failure };
}

function getNegativeTtl(response) {
  const soa = (Array.isArray(response?.authority) ? response.authority : []).find((record) => record.type === 'SOA');
  if (!soa) return null;
  const fields = String(soa.data || '').split(/\s+/);
  const minimum = Number(fields.at(-1));
  const ttl = Number(soa.ttl);
  return Number.isFinite(ttl) && Number.isFinite(minimum) ? Math.min(ttl, minimum) : (Number.isFinite(ttl) ? ttl : null);
}

async function inspectNegativeCaching(domain, context) {
  const queryName = `missing-${crypto.randomBytes(6).toString('hex')}.${domain}`;
  const first = await context.query(queryName, 'A', { noCache: true });
  const second = await context.query(queryName, 'A', { noCache: true });
  const firstTtl = getNegativeTtl(first);
  const secondTtl = getNegativeTtl(second);
  return {
    queryName,
    firstRcode: first.rcodeName || null,
    secondRcode: second.rcodeName || null,
    firstNegativeTtlSeconds: firstTtl,
    secondNegativeTtlSeconds: secondTtl,
    ttlDeltaSeconds: Number.isFinite(firstTtl) && Number.isFinite(secondTtl) ? firstTtl - secondTtl : null,
    cacheTtlDecreased: Number.isFinite(firstTtl) && Number.isFinite(secondTtl) && secondTtl < firstTtl,
    serveStaleEvidence: 'not-tested',
    note: 'The same unique name is queried twice without the app cache to estimate negative TTL. Serve-stale requires waiting beyond expiry and is not claimed by this quick check.',
  };
}

function hasTxtPrefix(response, prefix) {
  return response.answers.filter((record) => record.type === 'TXT').map((record) => record.data).find((value) => value.trim().toLowerCase().startsWith(prefix.toLowerCase())) || null;
}

async function inspectEmailSecurity(domain, selector, context) {
  const names = {
    apexTxt: [domain, 'TXT'],
    mx: [domain, 'MX'],
    dmarc: [`_dmarc.${domain}`, 'TXT'],
    dkim: [`${selector}._domainkey.${domain}`, 'TXT'],
    mtaSts: [`_mta-sts.${domain}`, 'TXT'],
    tlsRpt: [`_smtp._tls.${domain}`, 'TXT'],
  };
  const entries = await Promise.all(Object.entries(names).map(async ([key, [name, type]]) => [key, await context.query(name, type)]));
  const results = Object.fromEntries(entries);
  const mxHosts = results.mx.answers.filter((record) => record.type === 'MX')
    .map((record) => record.data.trim().split(/\s+/).at(-1).replace(/\.$/, '').toLowerCase()).filter(Boolean).slice(0, 4);
  const tlsa = await Promise.all(mxHosts.map(async (host) => [host, await context.query(`_25._tcp.${host}`, 'TLSA', { dnssec: true })]));
  const spf = hasTxtPrefix(results.apexTxt, 'v=spf1');
  const dmarc = hasTxtPrefix(results.dmarc, 'v=dmarc1');
  const dkim = results.dkim.answers.filter((record) => record.type === 'TXT');
  const mtaSts = hasTxtPrefix(results.mtaSts, 'v=stsv1');
  const tlsRpt = hasTxtPrefix(results.tlsRpt, 'v=tlsrptv1');
  const dane = tlsa.flatMap(([host, response]) => response.answers.filter((record) => record.type === 'TLSA').map((record) => ({ host, ...record })));
  const recordState = (response, present, value = null) => ({
    present: Boolean(present),
    value,
    status: response?.errorCode || response?.rcodeName || 'unknown',
    errorCode: response?.errorCode || null,
  });
  return {
    selector,
    records: {
      spf: recordState(results.apexTxt, spf, spf),
      dmarc: recordState(results.dmarc, dmarc, dmarc),
      dkim: { ...recordState(results.dkim, dkim.length > 0), values: dkim.map((record) => record.data) },
      mx: results.mx.answers.filter((record) => record.type === 'MX'),
      mxStatus: { status: results.mx.errorCode || results.mx.rcodeName || 'unknown', errorCode: results.mx.errorCode || null },
      mtaSts: { ...recordState(results.mtaSts, mtaSts, mtaSts), policyHost: `mta-sts.${domain}` },
      tlsRpt: recordState(results.tlsRpt, tlsRpt, tlsRpt),
      dane: {
        present: dane.length > 0,
        records: dane,
        dnssecValidated: dane.length > 0 && tlsa.every(([, response]) => Boolean(response.authenticatedData)),
        status: tlsa.length ? tlsa.map(([host, response]) => `${host}: ${response.rcodeName || response.errorCode || 'unknown'}${response.authenticatedData ? ' · AD' : ''}`).join(', ') : (results.mx.errorCode || 'no-mx'),
        responses: tlsa.map(([host, response]) => ({ host, rcodeName: response.rcodeName || null, errorCode: response.errorCode || null, authenticatedData: Boolean(response.authenticatedData) })),
      },
    },
    note: 'DKIM is checked for the entered selector only; absence of that selector is not proof that the domain has no DKIM keys.',
  };
}

async function inspectAudit(domain, options = {}, dependencies = {}) {
  const context = dependencies.context || createDohContext({ fetchImpl: dependencies.fetchImpl, timeoutMs: options.timeoutMs });
  const systemResolver = dependencies.systemResolver || dns;
  const selector = normalizeSelector(options.dkimSelector);
  const recordType = String(options.recordType || 'A').toUpperCase();
  if (!AUDIT_RECORD_TYPES.includes(recordType)) throw new Error('INVALID_AUDIT_RECORD_TYPE');
  const systemDnsServers = normalizeIpList(options.systemDnsServers || []);
  const comparisonResolvers = {
    systemDnsServers,
    lanResolvers: normalizeIpList(options.lanResolvers || []),
    vpnResolvers: normalizeIpList(options.vpnResolvers || []),
  };
  const tasks = {
    delegation: () => traceDelegation(domain, context, { ...dependencies, recordType }),
    dnssecChain: () => inspectDnssecChain(domain, context),
    ecsLeak: () => inspectEcsLeak(systemResolver, options.timeoutMs || 2500),
    quicTransports: () => inspectQuicTransports({ doqHost: options.doqHost, execFileImpl: dependencies.execFileImpl }),
    bootstrap: () => inspectBootstrap(options.bootstrapHostname, systemDnsServers, dependencies),
    nat64: () => inspectNat64(systemResolver, options.timeoutMs || 2500),
    resolverViews: () => compareResolverViews(domain, context, systemResolver, { ...comparisonResolvers, ...dependencies }),
    wildcard: () => inspectWildcard(domain, context),
    cnameChain: () => traceCnameChain(domain, context),
    negativeCaching: () => inspectNegativeCaching(domain, context),
    emailSecurity: () => inspectEmailSecurity(domain, selector, context),
  };
  const resultEntries = await Promise.all(Object.entries(tasks).map(async ([key, task]) => {
    try { return [key, await task()]; }
    catch (error) { return [key, { errorCode: error.code || error.message || 'AUDIT_FAILED', error: error.message || 'Audit failed.' }]; }
  }));
  const data = Object.fromEntries(resultEntries);
  data.authoritativeConsistency = await inspectAuthoritativeConsistency(domain, data.delegation, dependencies).catch((error) => ({ errorCode: error.code || 'AUTHORITATIVE_AUDIT_FAILED', error: error.message }));
  return { checkedAt: new Date().toISOString(), domain, recordType, ...data };
}

async function getDnsSnapshot(domain, options = {}) {
  domain = normalizeDomain(domain);
  const context = options.context || createDohContext({ fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs });
  const types = Array.isArray(options.types) ? options.types.map((type) => String(type).toUpperCase())
    .filter((type) => SNAPSHOT_TYPES.includes(type)).slice(0, SNAPSHOT_TYPES.length) : SNAPSHOT_TYPES;
  const records = {};
  const statuses = {};
  for (const type of types) {
    const response = await context.query(domain, type);
    records[type] = response.answers.filter((answer) => answer.type === type)
      .map(({ name, ttl, data }) => ({ name, ttl, data }))
      .sort((a, b) => `${a.name}|${a.data}`.localeCompare(`${b.name}|${b.data}`));
    statuses[type] = { rcodeName: response.rcodeName || null, errorCode: response.errorCode || null };
  }
  return { checkedAt: new Date().toISOString(), domain, records, statuses };
}

function snapshotTypeUsable(snapshot, type) {
  if (!Array.isArray(snapshot?.records?.[type])) return false;
  const status = snapshot.statuses?.[type];
  if (!status) return true;
  return !status.errorCode && ['NOERROR', 'NXDOMAIN'].includes(status.rcodeName);
}

function snapshotRecordKey(record, type) {
  const name = String(record?.name || '').replace(/\.$/, '').toLowerCase();
  let data = String(record?.data || '').trim();
  if (['A', 'AAAA', 'MX', 'NS', 'CNAME'].includes(type)) data = data.toLowerCase();
  return `${name}|${data}`;
}

function compareDnsSnapshots(previous, current, types = SNAPSHOT_TYPES) {
  const changes = [];
  for (const type of types.map((value) => String(value).toUpperCase()).filter((value) => SNAPSHOT_TYPES.includes(value))) {
    if (!snapshotTypeUsable(previous, type) || !snapshotTypeUsable(current, type)) continue;
    const oldRecords = previous.records[type];
    const newRecords = current.records[type];
    const oldByKey = new Map(oldRecords.map((record) => [snapshotRecordKey(record, type), record]));
    const newByKey = new Map(newRecords.map((record) => [snapshotRecordKey(record, type), record]));
    const removed = [...oldByKey.entries()].filter(([key]) => !newByKey.has(key)).map(([, record]) => record);
    const added = [...newByKey.entries()].filter(([key]) => !oldByKey.has(key)).map(([, record]) => record);
    if (added.length || removed.length) changes.push({ type, added, removed });
  }
  return changes;
}

function redactDiagnosticText(value) {
  let text = String(value).slice(0, 4000);
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted email]');
  text = text.replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g, (match) => net.isIP(match.split('/')[0]) ? '[redacted IP]' : match);
  text = text.replace(/(?<![0-9a-z])\[?[0-9a-f:.%]{2,}\]?(?![0-9a-z])/gi, (match) => {
    const address = match.replace(/^\[|\]$/g, '').split('%')[0];
    return net.isIP(address) ? '[redacted IP]' : match;
  });
  text = text.replace(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}\b/gi, '[redacted hostname]');
  text = text.replace(/\b(?:[a-f0-9]{2}:){5}[a-f0-9]{2}\b/gi, '[redacted MAC]');
  return text;
}

const SENSITIVE_DIAGNOSTIC_KEYS = /^(?:domain|hostname|host|name|zone|target|resolver|address|ip|clientSubnet|queryName|interfaceName|interface|networkInterface|localAddresses|configuredDnsServers|systemDnsServers|matchingSystemDnsAddresses|doqHost|bootstrapHostname|serverAddress|server|servers|nameserver|nameservers)$/i;

function anonymizeDiagnosticValue(value, key = '', depth = 0) {
  if (SENSITIVE_DIAGNOSTIC_KEYS.test(String(key))) return '[redacted]';
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return redactDiagnosticText(value);
  if (depth >= 12) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 500).map((item) => anonymizeDiagnosticValue(item, '', depth + 1));
  if (typeof value !== 'object') return String(value);
  const result = {};
  const keys = Object.keys(value).slice(0, 200);
  let redactedKeyCount = 0;
  for (const originalKey of keys) {
    const cleanKey = redactDiagnosticText(originalKey);
    const keyLooksSensitive = cleanKey.includes('[redacted hostname]') || cleanKey.includes('[redacted IP]');
    const safeKey = keyLooksSensitive ? `[redacted-key-${++redactedKeyCount}]` : cleanKey.slice(0, 120);
    result[safeKey] = anonymizeDiagnosticValue(value[originalKey], originalKey, depth + 1);
  }
  return result;
}

function createAnonymizedDiagnosticBundle(input = {}) {
  return {
    format: 'dns-pulse-anonymized-diagnostics',
    version: 1,
    createdAt: new Date().toISOString(),
    redaction: {
      applied: true,
      fields: ['domains/hostnames', 'IPv4/IPv6 addresses', 'client subnets', 'emails', 'MAC addresses', 'local interfaces'],
      uploaded: false,
    },
    results: anonymizeDiagnosticValue({
      domainAudit: input.domainAudit || null,
      environment: input.environment || null,
      failover: input.failover || null,
      axfr: input.axfr || null,
      dnsChangeLog: input.dnsChangeLog || [],
    }),
  };
}

async function runDnsFailover(domain, recordType, resolverAddresses, options = {}) {
  domain = normalizeDomain(domain);
  const type = String(recordType || 'A').toUpperCase();
  if (!['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'].includes(type)) throw new Error('INVALID_FAILOVER_RECORD_TYPE');
  const addresses = normalizeIpList(resolverAddresses);
  if (!addresses.length || addresses.length > 8) throw new Error('INVALID_FAILOVER_RESOLVERS');
  const queryImpl = options.rawQueryImpl || rawUdpQuery;
  const runStartedAt = Date.now();
  const attempts = [];
  let activeResolver = null;
  let recoveryMs = null;
  for (const address of addresses) {
    const startedAt = Date.now();
    try {
      const response = await queryImpl(address, domain, type, { recursionDesired: true, timeoutMs: options.timeoutMs || 1500 });
      const successfulResponse = Boolean(response?.response && !response.truncated && [0, 3].includes(response.rcode));
      attempts.push({ address, responded: successfulResponse, rcode: response?.rcodeName || null, answerCount: Array.isArray(response?.answer) ? response.answer.length : 0, elapsedMs: Date.now() - startedAt, errorCode: successfulResponse ? null : (response?.rcodeName || 'NO_VALID_RESPONSE') });
      if (successfulResponse) {
        activeResolver = address;
        recoveryMs = Date.now() - runStartedAt;
        break;
      }
    } catch (error) {
      attempts.push({ address, responded: false, rcode: null, answerCount: 0, elapsedMs: Date.now() - startedAt, errorCode: error.code || 'DNS_QUERY_FAILED' });
    }
  }
  return {
    checkedAt: new Date().toISOString(),
    domain,
    recordType: type,
    resolverOrder: addresses,
    attempts,
    activeResolver,
    recoveredByFailover: Boolean(activeResolver && attempts.length > 1),
    recoveryMs,
    durationMs: Date.now() - runStartedAt,
    note: 'This is a non-invasive simulation: it queries resolvers in order and never changes the OS DNS configuration.',
  };
}

async function transferZone(serverAddress, domain, options = {}) {
  domain = normalizeDomain(domain);
  const address = String(serverAddress || '').split('%')[0];
  const family = net.isIP(address);
  if (!family) throw Object.assign(new Error('INVALID_AXFR_SERVER'), { code: 'INVALID_AXFR_SERVER' });
  const query = makeDnsQuery(domain, 'AXFR', { recursionDesired: false });
  const timeoutMs = Math.min(MAX_AXFR_DURATION_MS, Math.max(1000, Number(options.timeoutMs) || MAX_AXFR_DURATION_MS));
  const maxBytes = Math.min(MAX_AXFR_BYTES, Math.max(1024, Number(options.maxBytes) || MAX_AXFR_BYTES));
  return new Promise((resolve) => {
    let socket;
    let timer;
    let finished = false;
    let received = Buffer.alloc(0);
    let bytesReceived = 0;
    let messageCount = 0;
    let recordCount = 0;
    let firstSoaSeen = false;
    let firstSoaData = null;
    let finalSoaSeen = false;
    const records = [];
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve({
        checkedAt: new Date().toISOString(), domain, serverAddress: address,
        transferred: Boolean(firstSoaSeen && finalSoaSeen && result.complete),
        firstSoaSeen, finalSoaSeen, messageCount, recordCount, bytesReceived,
        records: records.slice(0, 200), ...result,
      });
    };
    timer = setTimeout(() => finish({ complete: false, status: 'timeout', errorCode: 'AXFR_TIMEOUT' }), timeoutMs);
    timer.unref?.();
    try {
      const createConnectionImpl = options.createConnectionImpl || net.createConnection;
      socket = createConnectionImpl({ host: address, port: 53, family });
      socket.setNoDelay(true);
      socket.once('connect', () => socket.write(frameDnsTcpQuery(query.packet)));
      socket.on('data', (chunk) => {
        bytesReceived += chunk.length;
        if (bytesReceived > maxBytes) { finish({ complete: false, status: 'size-limit', errorCode: 'AXFR_SIZE_LIMIT' }); return; }
        received = Buffer.concat([received, chunk]);
        while (received.length >= 2) {
          const length = received.readUInt16BE(0);
          if (length < 12 || received.length < length + 2) break;
          const packet = received.subarray(2, length + 2);
          received = received.subarray(length + 2);
          const message = parseDnsMessage(packet);
          if (!message || message.id !== query.id || !message.response || (message.flags & 0x7800) !== 0) {
            finish({ complete: false, status: 'invalid-response', errorCode: 'AXFR_INVALID_DNS_MESSAGE' });
            return;
          }
          if (messageCount === 0) {
            const question = message.questions[0];
            if (!question || question.name.toLowerCase() !== domain.toLowerCase()
              || question.type !== 'AXFR' || question.class !== 1) {
              finish({ complete: false, status: 'invalid-response', errorCode: 'AXFR_QUESTION_MISMATCH' });
              return;
            }
          }
          messageCount += 1;
          if (messageCount > MAX_AXFR_RECORDS) { finish({ complete: false, status: 'record-limit', errorCode: 'AXFR_RECORD_LIMIT' }); return; }
          if (message.rcode !== 0) { finish({ complete: false, status: 'refused-or-error', errorCode: `AXFR_${message.rcodeName}` }); return; }
          for (const [index, record] of message.answer.entries()) {
            recordCount += 1;
            if (recordCount > MAX_AXFR_RECORDS) { finish({ complete: false, status: 'record-limit', errorCode: 'AXFR_RECORD_LIMIT' }); return; }
            if (record.class !== 1) continue;
            if (record.type === 'SOA' && record.name.toLowerCase() === domain.toLowerCase()) {
              if (typeof record.data !== 'string' || !record.data.trim()) {
                finish({ complete: false, status: 'invalid-response', errorCode: 'AXFR_INVALID_SOA' });
                return;
              }
              if (!firstSoaSeen) {
                firstSoaSeen = true;
                firstSoaData = record.data;
              } else if (record.data === firstSoaData && index === message.answer.length - 1) {
                finalSoaSeen = true;
              } else {
                finish({ complete: false, status: 'incomplete-transfer', errorCode: 'AXFR_SOA_MISMATCH' });
                return;
              }
            }
            if (records.length < 200) records.push({ name: record.name, type: record.type, ttl: record.ttl, data: record.data });
          }
          if (finalSoaSeen) { finish({ complete: true, status: 'zone-transfer-allowed', errorCode: null }); return; }
        }
      });
      socket.once('error', (error) => finish({ complete: false, status: 'connection-error', errorCode: error.code || 'AXFR_CONNECTION_ERROR' }));
      socket.once('end', () => finish({ complete: false, status: firstSoaSeen ? 'incomplete-transfer' : 'denied-or-unavailable', errorCode: firstSoaSeen ? 'AXFR_INCOMPLETE' : 'AXFR_NOT_ALLOWED' }));
    } catch (error) {
      finish({ complete: false, status: 'connection-error', errorCode: error.code || 'AXFR_CONNECTION_ERROR' });
    }
  });
}

async function runAxfrCheck(domain, options = {}) {
  domain = normalizeDomain(domain);
  const systemResolver = options.systemResolver || dns;
  let serverAddress = String(options.serverAddress || '').trim();
  if (!serverAddress) {
    let nameservers = [];
    try { nameservers = await withTimeout(systemResolver.resolveNs(domain), 3000, 'NS_LOOKUP_TIMEOUT'); } catch { /* The explicit zone test will return a bounded failure below. */ }
    for (const nameserver of (nameservers || []).slice(0, 4)) {
      const addresses = await resolveNsAddresses(nameserver, options.lookupImpl || dns.lookup);
      if (addresses.length) { serverAddress = addresses[0]; break; }
    }
  }
  if (!serverAddress) return { checkedAt: new Date().toISOString(), domain, transferred: false, status: 'no-authoritative-address', errorCode: 'NO_AUTHORITATIVE_ADDRESS', records: [] };
  return transferZone(serverAddress, domain, options);
}

function createDnsEnvironment({ configuredDnsServers = [], localAddresses = [], profile = null } = {}) {
  const interfaces = [profile, ...(profile?.alternateInterfaces || [])].filter(Boolean);
  const activeKinds = new Set((profile?.routeInterfaces || []).map((route) => route.kind).filter(Boolean));
  const vpnInterfaces = interfaces.filter((adapter) => adapter.kind === 'vpn' || /vpn|tunnel|wireguard|tailscale|zerotier/i.test(`${adapter.name || ''} ${adapter.description || ''}`));
  return {
    checkedAt: new Date().toISOString(),
    configuredDnsServers: normalizeIpList(configuredDnsServers),
    localAddresses: normalizeIpList(localAddresses),
    activeInterface: profile ? { name: profile.name || null, kind: profile.kind || null, status: profile.status || null, platform: profile.platform || null } : null,
    activeRouteKinds: [...activeKinds],
    vpnInterfaces: vpnInterfaces.map((adapter) => ({ name: adapter.name || null, kind: adapter.kind || null, status: adapter.status || null })),
    vpnLikelyActive: vpnInterfaces.length > 0 && (activeKinds.has('vpn') || vpnInterfaces.some((adapter) => /connected|up|active/i.test(adapter.status || ''))),
    dnsUsesLocalAddress: normalizeIpList(configuredDnsServers).some((address) => normalizeIpList(localAddresses).includes(address)),
    limitation: 'Reports OS-visible interfaces and DNS addresses only. It cannot inspect browser-specific secure-DNS settings or prove that all traffic is routed through a VPN.',
  };
}

async function runDomainAudit(input, dependencies = {}) {
  const domain = normalizeDomain(input?.domain);
  const selector = normalizeSelector(input?.dkimSelector);
  const bootstrapHostname = normalizeDnsHostname(input?.bootstrapHostname || 'cloudflare-dns.com');
  const doqHost = normalizeDnsHostname(input?.doqHost || '1.1.1.1');
  const recordType = String(input?.recordType || 'A').toUpperCase();
  if (!AUDIT_RECORD_TYPES.includes(recordType)) throw new Error('INVALID_AUDIT_RECORD_TYPE');
  const systemDnsServers = normalizeIpList(input?.systemDnsServers || []);
  const lanResolvers = normalizeIpList(input?.lanResolvers || []).slice(0, 4);
  const vpnResolvers = normalizeIpList(input?.vpnResolvers || []).slice(0, 4);
  const context = createDohContext({ fetchImpl: dependencies.fetchImpl, timeoutMs: input?.timeoutMs });
  const result = await inspectAudit(domain, {
    ...input, dkimSelector: selector, bootstrapHostname, doqHost, recordType, systemDnsServers, lanResolvers, vpnResolvers,
  }, { ...dependencies, context });
  return { ...result, bootstrapHostname, doqHost, lanResolvers, vpnResolvers };
}

module.exports = {
  AUDIT_RECORD_TYPES,
  DOH_RESOLVERS,
  MAX_AXFR_BYTES,
  MAX_AXFR_RECORDS,
  MAX_AXFR_DURATION_MS,
  SNAPSHOT_TYPES,
  anonymizeDiagnosticValue,
  classifyEcsDebug,
  compareDnsSnapshots,
  compareResolverViews,
  createAnonymizedDiagnosticBundle,
  createDnsEnvironment,
  createDohContext,
  decodeNat64Address,
  getDnsSnapshot,
  getNegativeTtl,
  inspectAuthoritativeConsistency,
  inspectBootstrap,
  inspectDnssecChain,
  inspectEmailSecurity,
  inspectEcsLeak,
  inspectNat64,
  inspectNegativeCaching,
  inspectQuicTransports,
  inspectWildcard,
  inspectAudit,
  normalizeDomain,
  normalizeDnsHostname,
  normalizeSelector,
  queryDohJson,
  rawUdpQuery,
  redactDiagnosticText,
  runAxfrCheck,
  runDnsFailover,
  runDomainAudit,
  traceCnameChain,
  traceDelegation,
  transferZone,
};
