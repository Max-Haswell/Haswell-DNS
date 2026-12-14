'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { frameDnsTcpQuery, makeDnsQuery } = require('../lib/dns-wire');
const tools = require('../lib/domain-tools');

function dohResponse(status = 0, answer = [], authority = []) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ Status: status, Answer: answer, Authority: authority }),
  };
}

function record(name, type, data, ttl = 120) {
  return { name, type, data, ttl };
}

test('normalizes IDN domains, DNS hostnames, and DKIM selectors while rejecting unsafe input', () => {
  assert.equal(tools.normalizeDomain(' Example.COM. '), 'example.com');
  assert.equal(tools.normalizeDomain('пример.рф'), 'xn--e1afmkfd.xn--p1ai');
  assert.equal(tools.normalizeDnsHostname('[2001:db8::1]'), '2001:db8::1');
  assert.equal(tools.normalizeSelector('Selector_1'), 'selector_1');
  assert.throws(() => tools.normalizeDomain('localhost'), /INVALID_DOMAIN/);
  assert.throws(() => tools.normalizeDomain('https://example.com'), /INVALID_DOMAIN/);
  assert.throws(() => tools.normalizeDomain('example..com'), /INVALID_DOMAIN/);
  assert.throws(() => tools.normalizeSelector('bad.selector'), /INVALID_DKIM_SELECTOR/);
});

test('queries DoH JSON with DNSSEC controls and bounds records', async () => {
  let requestedUrl;
  let requestedOptions;
  const result = await tools.queryDohJson('example.com', 'A', {
    dnssec: true,
    fetchImpl: async (url, options) => {
      requestedUrl = new URL(url);
      requestedOptions = options;
      return dohResponse(0, [
        { name: 'example.com.', type: 1, TTL: 300, data: '93.184.216.34' },
        { name: 'example.com.', type: 28, TTL: 300, data: '2606:2800:220:1:248:1893:25c8:1946' },
      ], [record('example.com.', 6, 'ns.example.com hostmaster.example.com 1 2 3 4 60')]);
    },
  });

  assert.equal(requestedUrl.searchParams.get('do'), '1');
  assert.equal(requestedUrl.searchParams.get('name'), 'example.com');
  assert.equal(requestedOptions.headers.Accept, 'application/dns-json');
  assert.equal(result.rcodeName, 'NOERROR');
  assert.equal(result.answers[0].type, 'A');
  assert.equal(result.answers[0].ttl, 300);
  assert.equal(result.authority[0].type, 'SOA');
});

test('DoH context caches regular requests but bypasses its cache for freshness probes', async () => {
  let calls = 0;
  const context = tools.createDohContext({
    fetchImpl: async () => {
      calls += 1;
      return dohResponse(0, [record('example.com.', 1, `192.0.2.${calls}`)]);
    },
  });
  const first = await context.query('example.com', 'A');
  const second = await context.query('example.com', 'A');
  const fresh = await context.query('example.com', 'A', { noCache: true });
  assert.equal(calls, 2);
  assert.equal(first.answers[0].data, second.answers[0].data);
  assert.notEqual(first.answers[0].data, fresh.answers[0].data);
});

test('validates ECS debug evidence and avoids claiming that absence proves no leakage', () => {
  const reported = tools.classifyEcsDebug([['resolver: ns.example.net; EDNS0-client-subnet 203.0.113.0/24']]);
  assert.equal(reported.status, 'subnet-reported');
  assert.equal(reported.clientSubnet, '203.0.113.0/24');
  assert.equal(reported.locationInference, 'subnet-may-reveal-network-region');
  assert.match(reported.note, /does not geolocate|not necessarily/i);

  const absent = tools.classifyEcsDebug([['no ecs field returned']]);
  assert.equal(absent.status, 'not-reported-by-probe');
  assert.match(absent.note, /does not prove/i);
  assert.equal(tools.classifyEcsDebug([['EDNS client subnet 999.2.3.4/24']]).clientSubnet, null);
});

test('walks a DNSSEC chain from the root and identifies the first unconfirmed zone', async () => {
  const context = {
    query: async (zone, type) => {
      const isCom = zone === 'com';
      const isApex = zone === 'example.com';
      if (type === 'DS') {
        const data = isCom ? '1 13 2 ABCD' : '2 13 2 DCBA';
        return { answers: [record(zone, 'DS', data)], authority: [record(zone, 'RRSIG', 'DS 13 1')], authenticatedData: true, rcodeName: 'NOERROR' };
      }
      return {
        answers: [record(zone, 'DNSKEY', '257 3 13 ZmFrZQ==')],
        authority: [record(zone, 'RRSIG', 'DNSKEY 13 1')],
        authenticatedData: !(isApex),
        rcodeName: 'NOERROR',
      };
    },
  };
  const result = await tools.inspectDnssecChain('example.com', context);
  assert.deepEqual(result.chain.map((zone) => zone.zone), ['.', 'com', 'example.com']);
  assert.equal(result.chain[0].status, 'secure');
  assert.equal(result.chain[2].status, 'validation-not-confirmed');
  assert.equal(result.failurePoint.zone, 'example.com');
  assert.equal(result.dnssecValidatedByResolver, false);
});

test('bounds DNSSEC queries for deep domains and never confirms an incomplete sampled chain', async () => {
  const domain = Array.from({ length: 20 }, (_, index) => `zone${index}`).join('.') + '.example';
  let calls = 0;
  const context = { query: async (zone, type) => {
    calls += 1;
    return {
      answers: [record(zone, type, type === 'DS' ? '1 13 2 ABCD' : '257 3 13 ZmFrZQ==')],
      authority: [],
      rcodeName: 'NOERROR',
      authenticatedData: true,
    };
  } };
  const result = await tools.inspectDnssecChain(domain, context);
  assert.equal(result.chain.length, 16);
  assert.equal(result.truncated, true);
  assert.equal(result.chain.at(-1).zone, domain);
  assert.equal(calls, 31);
  assert.equal(result.secureChainIntact, false);
  assert.equal(result.dnssecValidatedByResolver, false);
  assert.match(result.note, /unchecked intermediate zones/i);
});

test('marks unsigned DNSSEC delegations without mislabeling them as a signature failure', async () => {
  const context = {
    query: async (zone, type) => {
      if (type === 'DS' && zone === 'example.com') return { answers: [], authority: [], rcodeName: 'NOERROR', authenticatedData: true };
      if (type === 'DS') return { answers: [record(zone, 'DS', '1 13 2 ABCD')], authority: [], rcodeName: 'NOERROR', authenticatedData: true };
      return { answers: [record(zone, 'DNSKEY', '257 3 13 ZmFrZQ==')], authority: [], rcodeName: 'NOERROR', authenticatedData: true };
    },
  };
  const result = await tools.inspectDnssecChain('example.com', context);
  assert.equal(result.chain.at(-1).status, 'unsigned-delegation');
  assert.equal(result.unsignedDelegationSeen, true);
  assert.equal(result.failurePoint.status, 'unsigned-delegation');
});

test('detects RFC 7050 NAT64 pairs and confirms AAAA synthesis from ipv4only.arpa', async () => {
  assert.deepEqual(tools.decodeNat64Address('64:ff9b::c000:aa', 96), {
    ipv4: '192.0.0.170', prefix: '0064ff9b0000000000000000', prefixLength: 96,
  });
  assert.equal(tools.decodeNat64Address('64:ff9b::c000:ab', 96).ipv4, '192.0.0.171');
  assert.equal(tools.decodeNat64Address('64:ff9b::c000:aa', 64), null);
  assert.equal(tools.decodeNat64Address('2001:db8:1:2:c0:0:aa00:0', 64).ipv4, '192.0.0.170');

  const resolver = {
    resolve4: async () => ['192.0.0.170', '192.0.0.171'],
    resolve6: async () => ['64:ff9b::c000:aa', '64:ff9b::c000:ab'],
  };
  const result = await tools.inspectNat64(resolver);
  assert.equal(result.detected, true);
  assert.equal(result.prefix, '64:ff9b::/96');
  assert.equal(result.ipv4OnlyAaaaSynthesized, true);
  assert.deepEqual(result.embeddedIpv4, ['192.0.0.170', '192.0.0.171']);
});

test('compares resolver views and separates split-horizon evidence from public geo differences', async () => {
  const fetchImpl = async (url) => {
    const request = new URL(url);
    const resolver = request.hostname === 'dns.google' ? 'google' : 'cloudflare';
    const type = request.searchParams.get('type');
    const data = type === 'A' ? (resolver === 'google' ? '198.51.100.2' : '198.51.100.1') : '2001:db8::1';
    const code = type === 'A' ? (resolver === 'google' ? 1 : 28) : 28;
    return dohResponse(0, [record('example.com.', code, data)]);
  };
  const systemResolver = {
    resolve4: async () => ['192.168.1.25'],
    resolve6: async () => ['fd00::25'],
  };
  const rawQueryImpl = async (address, _domain, type) => ({
    response: true, truncated: false, rcode: 0, rcodeName: 'NOERROR',
    answer: [record('example.com', type, address === '10.8.0.1' ? '10.8.0.25' : '192.168.1.25', 60)].map((item) => ({ ...item, class: 1 })),
  });
  const context = tools.createDohContext({ fetchImpl });
  const result = await tools.compareResolverViews('example.com', context, systemResolver, {
    systemDnsServers: ['192.168.1.1'], lanResolvers: ['192.168.1.1'], vpnResolvers: ['10.8.0.1'], rawQueryImpl,
  });
  assert.equal(result.splitHorizon.detected, true);
  assert.equal(result.splitHorizon.nonPublicAddressAnswers, true);
  assert.equal(result.geoSensitive.possible, true);
  assert.deepEqual(result.comparedResolvers.lan, ['192.168.1.1']);
  assert.deepEqual(result.comparedResolvers.vpn, ['10.8.0.1']);
});

test('does not call a public-resolver CDN difference split-horizon when the local view matches one public resolver', async () => {
  const fetchImpl = async (url) => {
    const request = new URL(url);
    const resolver = request.hostname === 'dns.google' ? 'google' : 'cloudflare';
    const type = request.searchParams.get('type');
    const data = type === 'A' ? (resolver === 'google' ? '198.51.100.2' : '198.51.100.1') : '2001:db8::2';
    return dohResponse(0, [record('example.com.', type === 'A' ? 1 : 28, data)]);
  };
  const systemResolver = {
    resolve4: async () => ['198.51.100.2'],
    resolve6: async () => ['2001:db8::2'],
  };
  const context = tools.createDohContext({ fetchImpl });
  const result = await tools.compareResolverViews('example.com', context, systemResolver);
  assert.equal(result.splitHorizon.detected, false);
  assert.equal(result.splitHorizon.differences.length, 0);
  assert.equal(result.geoSensitive.possible, true);
});

test('CNAME tracing catches loops and preserves the loop start index', async () => {
  const aliases = new Map([['a.example.com', 'b.example.com'], ['b.example.com', 'c.example.com'], ['c.example.com', 'a.example.com']]);
  const context = { query: async (name) => aliases.has(name)
    ? { answers: [record(name, 'CNAME', aliases.get(name), 60)], rcodeName: 'NOERROR' }
    : { answers: [], rcodeName: 'NXDOMAIN' } };
  const result = await tools.traceCnameChain('a.example.com', context);
  assert.equal(result.loopDetected, true);
  assert.equal(result.loopStartIndex, 0);
  assert.equal(result.chain.length, 3);
});

test('wildcard checks compare random labels against a reserved .invalid control name', async () => {
  const context = { query: async (name) => name.endsWith('.invalid')
    ? { answers: [record(name, 'A', '192.0.2.10')], rcodeName: 'NOERROR' }
    : { answers: [], rcodeName: 'NXDOMAIN' } };
  const result = await tools.inspectWildcard('example.com', context);
  assert.equal(result.wildcardLikely, false);
  assert.equal(result.syntheticNxdomainSuspected, true);
  assert.equal(result.nxdomainReference.rcode, 'NOERROR');
  assert.deepEqual(result.nxdomainReference.answers, ['192.0.2.10']);
});

test('recognizes wildcard CNAMEs whose targets are NXDOMAIN without calling them synthetic answers', async () => {
  const context = { query: async (name) => name.endsWith('.invalid')
    ? { answers: [], rcodeName: 'NXDOMAIN' }
    : { answers: [record(name, 'CNAME', 'missing-target.example.net')], rcodeName: 'NXDOMAIN' } };
  const result = await tools.inspectWildcard('example.com', context);
  assert.equal(result.wildcardLikely, true);
  assert.equal(result.syntheticNxdomainSuspected, false);
  assert.equal(result.status, 'wildcard-like-answer');
});

test('wildcard probes require stable positive answers across random labels', async () => {
  const context = {
    query: async (name, type) => name.endsWith('.invalid')
      ? { answers: [], rcodeName: 'NXDOMAIN' }
      : (type === 'A'
        ? { answers: [record('wild.example.com', 'A', '192.0.2.8')], rcodeName: 'NOERROR' }
        : { answers: [], rcodeName: 'NOERROR' }),
  };
  const result = await tools.inspectWildcard('example.com', context);
  assert.equal(result.wildcardLikely, true);
  assert.equal(result.syntheticNxdomainSuspected, false);
  assert.equal(new Set(result.probes.map((probe) => probe.name)).size, 3);
});

test('negative TTL uses min(SOA TTL, SOA minimum) and bypasses the in-process query cache', async () => {
  assert.equal(tools.getNegativeTtl({ authority: [record('example.com', 'SOA', 'ns hostmaster 1 2 3 4 60', 240)] }), 60);
  let calls = 0;
  const context = {
    query: async (_name, _type, options) => {
      assert.equal(options.noCache, true);
      calls += 1;
      return { rcodeName: 'NXDOMAIN', authority: [record('example.com', 'SOA', 'ns hostmaster 1 2 3 4 180', calls === 1 ? 180 : 160)] };
    },
  };
  const result = await tools.inspectNegativeCaching('example.com', context);
  assert.equal(calls, 2);
  assert.equal(result.firstNegativeTtlSeconds, 180);
  assert.equal(result.secondNegativeTtlSeconds, 160);
  assert.equal(result.cacheTtlDecreased, true);
  assert.equal(result.serveStaleEvidence, 'not-tested');
});

test('email security results distinguish missing records from query failures', async () => {
  const context = {
    query: async (name, type) => {
      if (name === 'example.com' && type === 'MX') return { answers: [], rcodeName: null, errorCode: 'DOH_TIMEOUT' };
      return { answers: [], rcodeName: 'NOERROR', errorCode: null };
    },
  };
  const result = await tools.inspectEmailSecurity('example.com', 'default', context);
  assert.equal(result.records.spf.present, false);
  assert.equal(result.records.spf.status, 'NOERROR');
  assert.equal(result.records.mxStatus.errorCode, 'DOH_TIMEOUT');
  assert.equal(result.records.dkim.status, 'NOERROR');
  assert.equal(result.records.dane.status, 'DOH_TIMEOUT');

  const daneContext = (authenticatedData) => ({
    query: async (name, type) => type === 'MX'
      ? { answers: [record('example.com', 'MX', '10 mail.example.com')], rcodeName: 'NOERROR', authenticatedData: true }
      : (type === 'TLSA'
        ? { answers: [record(name, 'TLSA', '3 1 1 CAFE')], rcodeName: 'NOERROR', authenticatedData }
        : { answers: [], rcodeName: 'NOERROR', authenticatedData: true }),
  });
  const validatedDane = await tools.inspectEmailSecurity('example.com', 'default', daneContext(true));
  assert.equal(validatedDane.records.dane.present, true);
  assert.equal(validatedDane.records.dane.dnssecValidated, true);
  const unvalidatedDane = await tools.inspectEmailSecurity('example.com', 'default', daneContext(false));
  assert.equal(unvalidatedDane.records.dane.present, true);
  assert.equal(unvalidatedDane.records.dane.dnssecValidated, false);
});

test('snapshots capture A/AAAA/MX/NS/CAA and ignore TTL-only changes in diffs', async () => {
  const context = { query: async (_domain, type) => ({
    rcodeName: 'NOERROR',
    errorCode: null,
    answers: type === 'A' ? [record('example.com', 'A', '192.0.2.1', 120)] : [],
  }) };
  const snapshot = await tools.getDnsSnapshot('example.com', { context });
  assert.deepEqual(Object.keys(snapshot.records), ['A', 'AAAA', 'MX', 'NS', 'CAA']);
  assert.equal(snapshot.records.A[0].data, '192.0.2.1');

  const previous = { records: { A: [record('example.com', 'A', '192.0.2.1', 500)], AAAA: [], MX: [], NS: [], CAA: [] } };
  const current = { records: { A: [record('EXAMPLE.COM.', 'A', '192.0.2.1', 10)], AAAA: [], MX: [], NS: [], CAA: [] } };
  assert.deepEqual(tools.compareDnsSnapshots(previous, current), []);
  current.records.A = [record('example.com', 'A', '192.0.2.2', 10)];
  const diff = tools.compareDnsSnapshots(previous, current);
  assert.equal(diff.length, 1);
  assert.equal(diff[0].type, 'A');
  assert.equal(diff[0].added[0].data, '192.0.2.2');
  assert.equal(diff[0].removed[0].data, '192.0.2.1');

  const oldCaa = { records: { CAA: [record('example.com', 'CAA', '0 issue "CA.example"') ] }, statuses: { CAA: { rcodeName: 'NOERROR' } } };
  const newCaa = { records: { CAA: [record('example.com', 'CAA', '0 issue "ca.example"') ] }, statuses: { CAA: { rcodeName: 'NOERROR' } } };
  assert.equal(tools.compareDnsSnapshots(oldCaa, newCaa).length, 1);
});

test('failover simulation reports the working resolver and measured recovery interval', async () => {
  const queried = [];
  const result = await tools.runDnsFailover('example.com', 'A', ['192.0.2.53', '192.0.2.54'], {
    rawQueryImpl: async (address) => {
      queried.push(address);
      if (address.endsWith('.53')) throw Object.assign(new Error('timeout'), { code: 'DNS_QUERY_TIMEOUT' });
      return { response: true, truncated: false, rcode: 0, rcodeName: 'NOERROR', answer: [record('example.com', 'A', '192.0.2.2')] };
    },
  });
  assert.deepEqual(queried, ['192.0.2.53', '192.0.2.54']);
  assert.equal(result.activeResolver, '192.0.2.54');
  assert.equal(result.recoveredByFailover, true);
  assert.equal(typeof result.recoveryMs, 'number');
  assert.match(result.note, /never changes the OS DNS/i);
});

test('DoQ and HTTP/3 probes report capability separately from successful negotiated transport', async () => {
  const calls = [];
  const execFileImpl = (command, args, _options, callback) => {
    calls.push({ command, args });
    if (args[0] === '-V') return callback(null, 'kdig 3.2 +QUIC');
    if (args[0] === '--version') return callback(null, 'curl 8.8.0\nFeatures: HTTP3');
    if (args.includes('+quic')) return callback(null, ';; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 1\n;; ANSWER SECTION:');
    if (args.includes('--http3-only')) return callback(null, '{"Status":0,"Answer":[]}\nDNS_PULSE_HTTP_VERSION=3');
    return callback(Object.assign(new Error('not found'), { code: 'ENOENT' }));
  };
  const result = await tools.inspectQuicTransports({ doqHost: '1.1.1.1', execFileImpl });
  assert.equal(result.doq.supported, true);
  assert.equal(result.doq.tested, true);
  assert.equal(result.doq.reachable, true);
  assert.equal(result.dohHttp3.supported, true);
  assert.equal(result.dohHttp3.httpVersion, '3');
  assert.equal(result.dohHttp3.reachable, true);
  assert.ok(calls.some((call) => call.args.includes('+quic')));
  assert.ok(calls.some((call) => call.args.includes('--http3-only')));
});

test('bootstrap check flags a possible endpoint/system-DNS overlap but does not claim a proven loop', async () => {
  const result = await tools.inspectBootstrap('resolver.example.com', ['192.0.2.10'], {
    lookupImpl: async () => [{ address: '192.0.2.10', family: 4 }],
  });
  assert.equal(result.status, 'resolved-by-system-dns');
  assert.equal(result.possibleLoop, true);
  assert.match(result.note, /does not prove/i);
});

test('local environment summary highlights VPN routes and documents browser-DNS limits', () => {
  const result = tools.createDnsEnvironment({
    configuredDnsServers: ['127.0.0.53', '192.168.1.1'],
    localAddresses: ['127.0.0.53', '192.168.1.20'],
    profile: {
      name: 'WireGuard', kind: 'vpn', status: 'Up', platform: 'linux',
      routeInterfaces: [{ kind: 'vpn' }],
      alternateInterfaces: [{ name: 'Wi-Fi', kind: 'wifi', status: 'up' }],
    },
  });
  assert.equal(result.dnsUsesLocalAddress, true);
  assert.equal(result.vpnLikelyActive, true);
  assert.match(result.limitation, /browser-specific secure-DNS/i);
});

test('anonymized diagnostic bundle redacts domains, addresses, email, and local interface identifiers', () => {
  const bundle = tools.createAnonymizedDiagnosticBundle({
    domainAudit: { domain: 'secret.example.com', answer: '192.0.2.44 2001:db8::1', owner: 'alice@example.org' },
    environment: { activeInterface: { name: 'Office-WiFi' }, configuredDnsServers: ['10.0.0.1'] },
    dnsChangeLog: [{ domain: 'secret.example.com', changes: [{ type: 'A', added: [{ data: '203.0.113.8' }] }] }],
  });
  const serialized = JSON.stringify(bundle);
  assert.equal(bundle.redaction.applied, true);
  assert.equal(bundle.redaction.uploaded, false);
  assert.doesNotMatch(serialized, /secret\.example\.com|192\.0\.2\.44|2001:db8::1|alice@example\.org|10\.0\.0\.1|203\.0\.113\.8|Office-WiFi/);
  assert.match(serialized, /redacted/);
});

test('AXFR validation and transfer bounds are explicit and domain input is normalized', async () => {
  assert.ok(tools.MAX_AXFR_BYTES <= 2_000_000);
  assert.ok(tools.MAX_AXFR_RECORDS <= 1000);
  assert.ok(tools.MAX_AXFR_DURATION_MS <= 8000);
  await assert.rejects(() => tools.transferZone('not-an-ip', 'example.com'), /INVALID_AXFR_SERVER/);
  await assert.rejects(() => tools.runAxfrCheck('https://example.com'), /INVALID_DOMAIN/);
});

test('AXFR checks exactly one discovered authoritative server and requires a matching opening/final SOA', async () => {
  const encodeName = (name) => Buffer.concat([
    ...name.split('.').map((label) => Buffer.concat([Buffer.from([Buffer.byteLength(label)]), Buffer.from(label)])),
    Buffer.from([0]),
  ]);
  const makeSoaFrame = (id, serial = 1) => {
    const query = makeDnsQuery('example.com', 'AXFR', { id, recursionDesired: false });
    const header = Buffer.alloc(12);
    header.writeUInt16BE(id, 0);
    header.writeUInt16BE(0x8400, 2); // Response, authoritative, NOERROR.
    header.writeUInt16BE(1, 4);
    header.writeUInt16BE(1, 6);
    const fields = Buffer.alloc(20);
    [serial, 3600, 600, 86400, 300].forEach((value, index) => fields.writeUInt32BE(value, index * 4));
    const rdata = Buffer.concat([encodeName('ns1.example.com'), encodeName('hostmaster.example.com'), fields]);
    const rr = Buffer.alloc(12);
    rr.writeUInt16BE(0xc00c, 0);
    rr.writeUInt16BE(6, 2); // SOA
    rr.writeUInt16BE(1, 4); // IN
    rr.writeUInt32BE(60, 6);
    rr.writeUInt16BE(rdata.length, 10);
    return frameDnsTcpQuery(Buffer.concat([header, query.packet.subarray(12), rr, rdata]));
  };
  const lookedUp = [];
  const connections = [];
  const systemResolver = { resolveNs: async () => ['ns1.example.com', 'ns2.example.com'] };
  const lookupImpl = async (name) => {
    lookedUp.push(name);
    return name === 'ns1.example.com'
      ? [{ address: '192.0.2.53', family: 4 }, { address: '192.0.2.54', family: 4 }]
      : [{ address: '198.51.100.53', family: 4 }];
  };
  const makeConnectionImpl = (serials) => (options) => {
    connections.push(options);
    const socket = new EventEmitter();
    socket.setNoDelay = () => {};
    socket.destroy = () => { socket.destroyed = true; };
    socket.write = (frame) => {
      const id = frame.readUInt16BE(2);
      const frames = serials.map((serial) => makeSoaFrame(id, serial));
      process.nextTick(() => socket.emit('data', Buffer.concat(frames)));
      return true;
    };
    process.nextTick(() => socket.emit('connect'));
    return socket;
  };

  const result = await tools.runAxfrCheck('example.com', { systemResolver, lookupImpl, createConnectionImpl: makeConnectionImpl([1, 1]) });
  assert.deepEqual(lookedUp, ['ns1.example.com']);
  assert.deepEqual(connections.map(({ host, port }) => [host, port]), [['192.0.2.53', 53]]);
  assert.equal(result.transferred, true);
  assert.equal(result.status, 'zone-transfer-allowed');
  assert.equal(result.firstSoaSeen, true);
  assert.equal(result.finalSoaSeen, true);
  assert.equal(result.messageCount, 2);
  assert.equal(result.recordCount, 2);

  const incomplete = await tools.runAxfrCheck('example.com', { systemResolver, lookupImpl, createConnectionImpl: makeConnectionImpl([1, 2]) });
  assert.equal(incomplete.transferred, false);
  assert.equal(incomplete.finalSoaSeen, false);
  assert.equal(incomplete.errorCode, 'AXFR_SOA_MISMATCH');
});
