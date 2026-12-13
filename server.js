'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const dnsModule = require('node:dns');
const dns = dnsModule.promises;
const dgram = require('node:dgram');
const { execFile } = require('node:child_process');
const { domainToASCII } = require('node:url');
const { createPingResult } = require('./lib/ping-output');
const { median } = require('./lib/statistics');
const { isLocalDeviceAddress, isPublicIpv4, maskLocalSystemDnsServers } = require('./lib/network-profile');
const { randomInt } = require('node:crypto');

const PUBLIC_DIR = path.join(__dirname, 'public');
const APP_VERSION = process.env.DNS_PULSE_VERSION || require('./package.json').version;
const PORT = Number.parseInt(process.env.PORT || '4173', 10);
const HAS_EXPLICIT_PORT = Boolean(process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';
const IS_DESKTOP = process.env.DNS_PULSE_DESKTOP === '1';
const MAX_BODY_BYTES = 24 * 1024;
const MAX_SERVERS = 32;
const RESOLVE_TIMEOUT_MS = 3000;
const DEFAULT_TIMEOUT_MS = 2000;
const DNS_RECORD_TYPES = { A: 1, AAAA: 28, CNAME: 5, MX: 15, NS: 2, TXT: 16 };
const ALLOWED_ATTEMPTS = [1, 3, 5];
const ALLOWED_TIMEOUTS = [1000, 2000, 3000, 5000];
const ALLOWED_CONCURRENCY = [1, 4, 8, 16];
const ALLOWED_MODES = ['both', 'dns', 'ping'];
const RCODE_NAMES = {
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
};

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

// Read the known UI assets once. This also keeps them accessible from the
// read-only snapshot filesystem inside the packaged Windows executable.
const PROVIDER_ICON_NAMES = ['cloudflare', 'google', 'quad9', 'opendns', 'adguard', 'yandex', 'cleanbrowsing', 'comodo'];
const STATIC_FILES = [
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
  ['/app-icon.svg', 'app-icon.svg'],
  ...PROVIDER_ICON_NAMES.map((name) => [`/icons/${name}.svg`, path.join('icons', `${name}.svg`)]),
];
const STATIC_ASSETS = new Map(STATIC_FILES.map(([route, fileName]) => {
  const extension = path.extname(fileName).toLowerCase();
  return [route, {
    body: fs.readFileSync(path.join(PUBLIC_DIR, fileName)),
    contentType: MIME_TYPES[extension] || 'application/octet-stream',
  }];
}));

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function readJson(req) {
  let body = '';
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) {
      const error = new Error('Размер запроса превышает допустимый лимит.');
      error.status = 413;
      throw error;
    }
    body += chunk.toString('utf8');
  }
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error('Не удалось прочитать JSON-запрос.');
    error.status = 400;
    throw error;
  }
}

function normalizeAddress(value) {
  if (typeof value !== 'string') throw new Error('Укажите IP-адрес или имя DNS-сервера.');
  let address = value.trim();
  if (address.startsWith('[') && address.endsWith(']')) {
    address = address.slice(1, -1);
  }
  if (!address) throw new Error('Пустой адрес.');

  const family = net.isIP(address);
  if (family) return { address, hostname: null, family };

  const hostname = domainToASCII(address.replace(/\.$/, ''));
  if (
    !hostname ||
    hostname.length > 253 ||
    hostname.split('.').some((label) =>
      label.length === 0 ||
      label.length > 63 ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
    )
  ) {
    throw new Error('Введите корректный IP-адрес или доменное имя без порта и схемы.');
  }

  return { address: hostname, hostname, family: 0 };
}

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function normalizeQueryDomain(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw badRequest('Укажите домен для DNS-запроса.');
  }
  const domain = domainToASCII(value.trim().replace(/\.$/, ''));
  if (
    !domain ||
    domain.length > 253 ||
    domain.split('.').some((label) =>
      label.length === 0 ||
      label.length > 63 ||
      !/^[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?$/i.test(label)
    )
  ) {
    throw badRequest('Введите корректный домен для DNS-запроса.');
  }
  return domain;
}

function normalizeTestSettings(value) {
  const input = value && typeof value === 'object' ? value : {};
  const domain = normalizeQueryDomain(input.domain ?? 'example.com');
  const recordType = String(input.recordType ?? 'A').toUpperCase();
  const attempts = Number(input.attempts ?? 1);
  const timeoutMs = Number(input.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const concurrency = Number(input.concurrency ?? 16);
  const mode = String(input.mode ?? 'both');

  if (!Object.hasOwn(DNS_RECORD_TYPES, recordType)) {
    throw badRequest('Выберите поддерживаемый тип DNS-записи.');
  }
  if (!ALLOWED_ATTEMPTS.includes(attempts)) {
    throw badRequest('Количество измерений должно быть 1, 3 или 5.');
  }
  if (!ALLOWED_TIMEOUTS.includes(timeoutMs)) {
    throw badRequest('Таймаут должен быть 1, 2, 3 или 5 секунд.');
  }
  if (!ALLOWED_CONCURRENCY.includes(concurrency)) {
    throw badRequest('Параллельность должна быть 1, 4, 8 или 16 серверов.');
  }
  if (!ALLOWED_MODES.includes(mode)) {
    throw badRequest('Выберите режим DNS, ICMP или DNS + ICMP.');
  }

  return { domain, recordType, attempts, timeoutMs, concurrency, mode };
}

function withTimeout(promise, timeoutMs, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(message);
      error.code = 'ETIMEDOUT';
      reject(error);
    }, timeoutMs);
    timer.unref?.();
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function resolveAddress(parsed) {
  if (parsed.family) return parsed.address;
  const records = await withTimeout(
    dns.lookup(parsed.hostname, { all: true, verbatim: false }),
    RESOLVE_TIMEOUT_MS,
    'Истекло время ожидания определения IP-адреса.'
  );
  if (!records.length) throw new Error('Для этого имени не найден IP-адрес.');
  const record = records.find((item) => item.family === 4) || records[0];
  return record.address;
}

function getPingArguments(address, timeoutMs, attempts) {
  const family = net.isIP(address);
  if (process.platform === 'win32') {
    return [...(family === 6 ? ['-6'] : []), '-n', String(attempts), '-w', String(timeoutMs), address];
  }
  if (process.platform === 'darwin' || process.platform === 'freebsd' || process.platform === 'openbsd') {
    return ['-n', '-c', String(attempts), '-W', String(timeoutMs), address];
  }
  return ['-n', '-c', String(attempts), '-W', String(Math.max(1, Math.ceil(timeoutMs / 1000))), address];
}

function pingHost(address, settings) {
  const { timeoutMs, attempts } = settings;
  return new Promise((resolve) => {
    execFile(
      'ping',
      getPingArguments(address, timeoutMs, attempts),
      { timeout: (timeoutMs * attempts) + 1000, windowsHide: true, maxBuffer: 64 * 1024, encoding: 'buffer' },
      (error, stdout = Buffer.alloc(0), stderr = Buffer.alloc(0)) => {
        resolve(createPingResult(error, Buffer.concat([stdout, stderr]), attempts));
      }
    );
  });
}

function makeDnsQuery(domain, recordType) {
  const ascii = domainToASCII(domain);
  const labels = ascii.split('.');
  const labelBuffers = labels.map((label) => {
    const bytes = Buffer.from(label, 'ascii');
    if (bytes.length === 0 || bytes.length > 63) throw new Error('Некорректное имя DNS-запроса.');
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  });
  const questionName = Buffer.concat([...labelBuffers, Buffer.from([0])]);
  const header = Buffer.alloc(12);
  const id = randomInt(0, 0x10000);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x0100, 2); // Standard query with recursion desired.
  header.writeUInt16BE(1, 4); // One question.
  const question = Buffer.alloc(4);
  question.writeUInt16BE(DNS_RECORD_TYPES[recordType], 0);
  question.writeUInt16BE(1, 2); // IN class.
  return { id, packet: Buffer.concat([header, questionName, question]) };
}

function dnsFailure(error, errorCode) {
  return {
    tested: true,
    responded: false,
    ms: null,
    rcode: null,
    rcodeName: null,
    errorCode,
    error,
  };
}

function networkErrorDetails(error, transport) {
  const protocol = `${transport.toUpperCase()}/53`;
  const errorCode = error?.code || 'SOCKET_ERROR';
  const messages = {
    EACCES: `${protocol}: доступ запрещён брандмауэром или системой`,
    EPERM: `${protocol}: доступ запрещён брандмауэром или системой`,
    ECONNREFUSED: `${protocol}: соединение отклонено`,
    ENETUNREACH: `${protocol}: сеть недоступна`,
    EHOSTUNREACH: `${protocol}: узел недоступен`,
    ETIMEDOUT: `${protocol}: истекло время подключения`,
  };
  return { errorCode, error: messages[errorCode] || `${protocol}: сетевая ошибка (${errorCode})` };
}

function parseDnsResponse(message, queryId, startedAt) {
  if (message.length < 12 || message.readUInt16BE(0) !== queryId) return null;
  const flags = message.readUInt16BE(2);
  if ((flags & 0x8000) === 0) return null;
  const rcode = flags & 0x000f;
  const rcodeName = RCODE_NAMES[rcode] || `RCODE ${rcode}`;
  return {
    tested: true,
    responded: true,
    ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
    rcode,
    rcodeName,
    errorCode: rcode === 0 ? null : `RCODE_${rcode}`,
    error: rcode === 0 ? null : rcodeName,
  };
}

function queryDns(address, settings) {
  return new Promise((resolve) => {
    const family = net.isIP(address);
    if (!family) {
      resolve(dnsFailure('Не удалось определить адрес DNS-сервера.', 'INVALID_ADDRESS'));
      return;
    }

    let query;
    try {
      query = makeDnsQuery(settings.domain, settings.recordType);
    } catch (error) {
      resolve(dnsFailure(error.message, 'INVALID_QUERY'));
      return;
    }

    const socket = dgram.createSocket(family === 6 ? 'udp6' : 'udp4');
    const startedAt = process.hrtime.bigint();
    let finished = false;
    let timer;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // The socket may not have finished connecting yet.
      }
      resolve(result);
    };
    timer = setTimeout(() => finish(dnsFailure('Таймаут DNS-запроса по UDP/53.', 'TIMEOUT')), settings.timeoutMs);

    socket.on('error', (error) => {
      finish(dnsFailure(networkErrorDetails(error, 'udp').error, networkErrorDetails(error, 'udp').errorCode));
    });
    socket.on('message', (message) => {
      const result = parseDnsResponse(message, query.id, startedAt);
      if (result) finish(result);
    });

    try {
      socket.connect(53, address, () => {
        socket.send(query.packet, (error) => {
          if (error) {
            const details = networkErrorDetails(error, 'udp');
            finish(dnsFailure(details.error, details.errorCode));
          }
        });
      });
    } catch (error) {
      const details = networkErrorDetails(error, 'udp');
      finish(dnsFailure(details.error, details.errorCode));
    }
  });
}

function queryDnsTcp(address, settings) {
  return new Promise((resolve) => {
    const family = net.isIP(address);
    if (!family) {
      resolve(dnsFailure('Не удалось определить адрес DNS-сервера.', 'INVALID_ADDRESS'));
      return;
    }

    let query;
    try {
      query = makeDnsQuery(settings.domain, settings.recordType);
    } catch (error) {
      resolve(dnsFailure(error.message, 'INVALID_QUERY'));
      return;
    }

    const startedAt = process.hrtime.bigint();
    let socket;
    let timer;
    let received = Buffer.alloc(0);
    let finished = false;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(result);
    };
    timer = setTimeout(() => finish(dnsFailure('Таймаут DNS-запроса по TCP/53.', 'TIMEOUT')), settings.timeoutMs);

    try {
      socket = net.createConnection({ host: address, port: 53, family });
      socket.setNoDelay(true);
      socket.on('connect', () => {
        const frame = Buffer.allocUnsafe(query.packet.length + 2);
        frame.writeUInt16BE(query.packet.length, 0);
        query.packet.copy(frame, 2);
        socket.write(frame, (error) => {
          if (error) {
            const details = networkErrorDetails(error, 'tcp');
            finish(dnsFailure(details.error, details.errorCode));
          }
        });
      });
      socket.on('data', (chunk) => {
        received = Buffer.concat([received, chunk]);
        if (received.length < 2) return;
        const messageLength = received.readUInt16BE(0);
        if (received.length < messageLength + 2) return;
        const result = parseDnsResponse(received.subarray(2, messageLength + 2), query.id, startedAt);
        if (result) finish(result);
      });
      socket.on('error', (error) => {
        const details = networkErrorDetails(error, 'tcp');
        finish(dnsFailure(details.error, details.errorCode));
      });
    } catch (error) {
      const details = networkErrorDetails(error, 'tcp');
      finish(dnsFailure(details.error, details.errorCode));
    }
  });
}

function makeEntry(value, index) {
  const address = typeof value?.address === 'string' ? value.address.trim() : '';
  const name = typeof value?.name === 'string' && value.name.trim()
    ? value.name.trim().slice(0, 80)
    : `Сервер ${index + 1}`;
  let parsed = null;
  let validationError = null;
  try {
    parsed = normalizeAddress(address);
  } catch (error) {
    validationError = error.message;
  }
  return { name, address, parsed, validationError };
}

async function queryDnsRepeated(address, settings) {
  const measurements = [];
  for (let attempt = 0; attempt < settings.attempts; attempt += 1) {
    measurements.push(await queryDns(address, settings));
  }
  const responses = measurements.filter((measurement) => measurement.responded);
  const times = responses.map((measurement) => measurement.ms).filter(Number.isFinite);
  const successful = responses.find((measurement) => measurement.rcode === 0);
  const lastResponse = responses[responses.length - 1];
  return {
    tested: true,
    responded: responses.length > 0,
    ms: median(times),
    minMs: times.length ? Math.min(...times) : null,
    maxMs: times.length ? Math.max(...times) : null,
    replies: responses.length,
    attempts: settings.attempts,
    rcode: successful?.rcode ?? lastResponse?.rcode ?? null,
    rcodeName: successful?.rcodeName ?? lastResponse?.rcodeName ?? null,
    errorCode: successful ? null : (lastResponse?.errorCode || measurements.at(-1)?.errorCode || 'TIMEOUT'),
    error: successful ? null : (lastResponse?.error || measurements.at(-1)?.error || 'Нет DNS-ответа'),
  };
}

async function probeServer(entry, settings) {
  const base = {
    name: entry.name,
    address: entry.address,
    ip: null,
    family: null,
    ping: { tested: false, reachable: false, ms: null, minMs: null, maxMs: null, replies: 0, attempts: settings.attempts, display: null, error: null },
    dns: { tested: false, responded: false, ms: null, minMs: null, maxMs: null, replies: 0, attempts: settings.attempts, rcode: null, rcodeName: null, error: null },
    error: null,
  };
  if (entry.validationError) {
    return { ...base, error: entry.validationError };
  }

  let ip;
  try {
    ip = await resolveAddress(entry.parsed);
  } catch (error) {
    return { ...base, error: error.message || 'Не удалось определить IP-адрес.' };
  }

  const family = net.isIP(ip);
  const pingTask = settings.mode === 'dns'
    ? Promise.resolve(base.ping)
    : pingHost(ip, settings);
  const dnsTask = settings.mode === 'ping'
    ? Promise.resolve(base.dns)
    : queryDnsRepeated(ip, settings);
  const [ping, dnsResult] = await Promise.all([pingTask, dnsTask]);
  return { ...base, ip, family, ping, dns: dnsResult };
}

async function probeServerSafely(entry, settings) {
  const resolveBudgetMs = entry.parsed?.family ? 0 : RESOLVE_TIMEOUT_MS;
  const dnsBudgetMs = settings.mode === 'ping' ? 0 : settings.timeoutMs * settings.attempts;
  const pingBudgetMs = settings.mode === 'dns' ? 0 : (settings.timeoutMs * settings.attempts) + 1000;
  const deadlineMs = resolveBudgetMs + Math.max(dnsBudgetMs, pingBudgetMs) + 750;
  try {
    return await withTimeout(
      probeServer(entry, settings),
      deadlineMs,
      'Превышено время ожидания проверки DNS-сервера.'
    );
  } catch (error) {
    const message = error.message || 'Не удалось завершить проверку DNS-сервера.';
    const errorCode = error.code || 'ETIMEDOUT';
    const pingTested = settings.mode !== 'dns';
    const dnsTested = settings.mode !== 'ping';
    return {
      name: entry.name,
      address: entry.address,
      ip: null,
      family: null,
      ping: {
        tested: pingTested,
        reachable: false,
        ms: null,
        minMs: null,
        maxMs: null,
        replies: 0,
        attempts: settings.attempts,
        display: null,
        error: pingTested ? message : null,
        errorCode: pingTested ? errorCode : null,
      },
      dns: {
        tested: dnsTested,
        responded: false,
        ms: null,
        minMs: null,
        maxMs: null,
        replies: 0,
        attempts: settings.attempts,
        rcode: null,
        rcodeName: null,
        error: dnsTested ? message : null,
        errorCode: dnsTested ? errorCode : null,
      },
      error: null,
    };
  }
}

function writeNdjson(res, event) {
  if (res.destroyed || res.writableEnded) return;
  res.write(`${JSON.stringify(event)}\n`);
}

async function streamTestResults(res, entries, settings) {
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Accel-Buffering': 'no',
  });
  const startedAt = Date.now();
  writeNdjson(res, { type: 'start', total: entries.length });
  await mapLimit(entries, settings.concurrency, async (entry, index) => {
    const result = await probeServerSafely(entry, settings);
    writeNdjson(res, { type: 'result', index, result });
    return result;
  });
  if (res.destroyed || res.writableEnded) return;
  writeNdjson(res, {
    type: 'done',
    settings,
    durationMs: Date.now() - startedAt,
    checkedAt: new Date().toISOString(),
  });
  res.end();
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }));
  return results;
}

function getConfiguredDnsServerAddresses() {
  try {
    return [...new Set(dnsModule.getServers().filter((address) => typeof address === 'string' && address.trim()))].slice(0, 8);
  } catch {
    return [];
  }
}

function getLocalInterfaceAddresses() {
  try {
    return Object.values(os.networkInterfaces()).flatMap((records) =>
      (records || []).map((record) => record.address).filter(Boolean)
    );
  } catch {
    return [];
  }
}

function getSystemDnsServers() {
  return maskLocalSystemDnsServers(getConfiguredDnsServerAddresses(), getLocalInterfaceAddresses());
}

async function resolveThroughSystemDns(domain, timeoutMs) {
  const startedAt = process.hrtime.bigint();
  try {
    const records = await withTimeout(
      dns.lookup(domain, { all: true, verbatim: false }),
      timeoutMs,
      'Истекло время системного DNS-запроса.'
    );
    const addresses = [...new Set(records.map((record) => record.address))];
    return {
      tested: true,
      responded: addresses.length > 0,
      addresses,
      ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
      errorCode: addresses.length ? null : 'NO_ADDRESS',
      error: addresses.length ? null : 'Системный DNS не вернул IP-адрес.',
    };
  } catch (error) {
    return {
      tested: true,
      responded: false,
      addresses: [],
      ms: null,
      errorCode: error.code || 'SYSTEM_DNS_ERROR',
      error: error.message || 'Не удалось разрешить имя через системный DNS.',
    };
  }
}

async function discoverUpstreamResolvers(timeoutMs = 2000) {
  const startedAt = process.hrtime.bigint();
  try {
    const addresses = await withTimeout(
      dns.resolve4('whoami.akamai.net'),
      timeoutMs,
      'Таймаут определения внешнего DNS-резолвера.'
    );
    const publicAddresses = [...new Set(addresses.filter(isPublicIpv4))];
    return {
      addresses: publicAddresses,
      method: 'whoami.akamai.net',
      ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
      errorCode: publicAddresses.length ? null : 'NON_PUBLIC_RESULT',
      error: publicAddresses.length ? null : 'DNS не вернул публичный адрес внешнего резолвера.',
    };
  } catch (error) {
    return {
      addresses: [],
      method: 'whoami.akamai.net',
      ms: null,
      errorCode: error.code || 'UPSTREAM_LOOKUP_FAILED',
      error: error.message || 'Не удалось определить внешний DNS-резолвер.',
    };
  }
}

function normalizeDiagnosticSettings(input) {
  const domain = normalizeQueryDomain(input?.domain ?? 'example.com');
  const recordType = String(input?.recordType ?? 'A').toUpperCase();
  const timeoutMs = Number(input?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  if (!Object.hasOwn(DNS_RECORD_TYPES, recordType)) throw badRequest('Выберите поддерживаемый тип DNS-записи.');
  if (!ALLOWED_TIMEOUTS.includes(timeoutMs)) throw badRequest('Таймаут должен быть 1, 2, 3 или 5 секунд.');
  return { domain, recordType, timeoutMs, attempts: 1 };
}

async function runNetworkDiagnostics(settings) {
  const configuredAddresses = getConfiguredDnsServerAddresses();
  const localInterfaceAddresses = getLocalInterfaceAddresses();
  const systemDnsServers = maskLocalSystemDnsServers(configuredAddresses, localInterfaceAddresses);
  const targets = new Map();
  for (const address of configuredAddresses.slice(0, 4)) {
    if (net.isIP(address)) targets.set(address, { address, local: isLocalDeviceAddress(address, localInterfaceAddresses), role: 'system' });
  }
  if (!targets.has('1.1.1.1')) targets.set('1.1.1.1', { address: '1.1.1.1', local: false, role: 'reference' });
  else targets.get('1.1.1.1').role = 'system-and-reference';

  const [systemLookup, upstreamResolver, probes] = await Promise.all([
    resolveThroughSystemDns(settings.domain, settings.timeoutMs),
    discoverUpstreamResolvers(Math.min(settings.timeoutMs, 2500)),
    Promise.all([...targets.values()].map(async (target) => {
      const [udp, tcp, ping] = await Promise.all([
        queryDns(target.address, settings),
        queryDnsTcp(target.address, settings),
        pingHost(target.address, settings),
      ]);
      return {
        address: target.local ? null : target.address,
        local: target.local,
        role: target.role,
        udp,
        tcp,
        ping,
      };
    })),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    settings: { domain: settings.domain, recordType: settings.recordType, timeoutMs: settings.timeoutMs },
    systemDnsServers,
    systemLookup,
    upstreamResolver,
    probes,
  };
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/info' && req.method === 'GET') {
    json(res, 200, { version: APP_VERSION });
    return;
  }

  if (pathname === '/api/network-profile' && req.method === 'GET') {
    const upstreamResolver = await discoverUpstreamResolvers();
    json(res, 200, {
      checkedAt: new Date().toISOString(),
      systemDnsServers: getSystemDnsServers(),
      upstreamResolver,
    });
    return;
  }

  if (pathname === '/api/diagnostics' && req.method === 'POST') {
    const body = await readJson(req);
    const settings = normalizeDiagnosticSettings(body);
    json(res, 200, await runNetworkDiagnostics(settings));
    return;
  }

  if (pathname === '/api/resolve' && req.method === 'POST') {
    const body = await readJson(req);
    if (!Array.isArray(body.servers) || body.servers.length > MAX_SERVERS) {
      json(res, 400, { error: `Передайте список не более чем из ${MAX_SERVERS} адресов.` });
      return;
    }
    const entries = body.servers.map(makeEntry);
    const items = await mapLimit(entries, 8, async (entry) => {
      if (entry.validationError) return { name: entry.name, address: entry.address, ip: null, error: entry.validationError };
      try {
        const ip = await resolveAddress(entry.parsed);
        return { name: entry.name, address: entry.address, ip, error: null };
      } catch (error) {
        return { name: entry.name, address: entry.address, ip: null, error: error.message || 'Не удалось определить IP-адрес.' };
      }
    });
    json(res, 200, { items });
    return;
  }

  if (pathname === '/api/test' && req.method === 'POST') {
    const body = await readJson(req);
    if (!Array.isArray(body.servers) || body.servers.length === 0 || body.servers.length > MAX_SERVERS) {
      json(res, 400, { error: `Передайте от 1 до ${MAX_SERVERS} DNS-серверов для проверки.` });
      return;
    }
    const settings = normalizeTestSettings(body.settings);
    const entries = body.servers.map(makeEntry);
    if (body.stream === true) {
      await streamTestResults(res, entries, settings);
      return;
    }
    const startedAt = Date.now();
    const results = await mapLimit(entries, settings.concurrency, (entry) => probeServerSafely(entry, settings));
    json(res, 200, { results, settings, durationMs: Date.now() - startedAt, checkedAt: new Date().toISOString() });
    return;
  }

  json(res, 404, { error: 'API-маршрут не найден.' });
}

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    json(res, 405, { error: 'Метод не поддерживается.' });
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    json(res, 400, { error: 'Некорректный адрес страницы.' });
    return;
  }
  const asset = STATIC_ASSETS.get(decodedPath);
  if (!asset) {
    json(res, 404, { error: 'Файл не найден.' });
    return;
  }
  const body = decodedPath === '/' || decodedPath === '/index.html'
    ? Buffer.from(asset.body.toString('utf8').replace('__DNS_PULSE_VERSION__', JSON.stringify(APP_VERSION)))
    : asset.body;

  res.writeHead(200, {
    'Content-Type': asset.contentType,
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    json(res, 400, { error: 'Некорректный URL.' });
    return;
  }

  const action = pathname.startsWith('/api/')
    ? handleApi(req, res, pathname)
    : serveStatic(req, res, pathname);
  action.catch((error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    json(res, error.status || 500, { error: error.status ? error.message : 'Внутренняя ошибка сервера.' });
  });
});

let usedFallbackPort = false;

server.on('listening', () => {
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : PORT;
  const url = `http://127.0.0.1:${actualPort}`;
  console.log(`DNS Pulse запущен: ${url}`);
  console.log(`Прослушивается интерфейс: ${HOST}:${actualPort}`);

});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && !usedFallbackPort && (!HAS_EXPLICIT_PORT || IS_DESKTOP)) {
    usedFallbackPort = true;
    console.warn(`Порт ${PORT} занят, выбираем свободный порт.`);
    server.listen(0, HOST);
    return;
  }
  console.error('Не удалось запустить сервер:', error.message);
  if (IS_DESKTOP) server.emit('startup-error', error);
  else process.exitCode = 1;
});

server.listen(PORT, HOST);
module.exports = server;
