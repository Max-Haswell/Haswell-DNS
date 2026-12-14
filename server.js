'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const dnsModule = require('node:dns');
const dns = dnsModule.promises;
const dgram = require('node:dgram');
const tls = require('node:tls');
const { execFile } = require('node:child_process');
const {
  getAvailableSpeedTestServers,
  normalizeSelectedSpeedServerId,
  normalizeSpeedTestDataLimitMb,
  normalizeSpeedTestIpFamily,
  normalizeSpeedTestLocation,
  normalizeSpeedTestStreamCount,
  runInternetSpeedTest,
} = require('./lib/speed-test');
const { domainToASCII } = require('node:url');
const { createPingResult } = require('./lib/ping-output');
const { median } = require('./lib/statistics');
const { DNS_RECORD_TYPES, makeDnsQuery, parseDnsResponse, frameDnsTcpQuery } = require('./lib/dns-wire');
const { isLocalDeviceAddress, isPublicIpv4, maskLocalSystemDnsServers } = require('./lib/network-profile');
const { getActiveNetworkInterface } = require('./lib/network-interface');
const {
  MAX_ADAPTIVE_TIMEOUT_MS,
  MAX_TRANSIENT_RETRIES,
  createCacheMissDomain,
  createDnsQueryRateLimiter,
  getAdaptiveDnsTimeoutMs,
  getDnsRetryDelayMs,
  getRouteFamilyAvailability,
  increaseAdaptiveDnsTimeoutMs,
  isFamilyRouteAvailable,
  isRetryableDnsFailure,
  nextAdaptiveConcurrency,
  rememberResolverLatency,
  summarizeResolverPath,
} = require('./lib/dns-probe');
const { getRouterErrorMessage, queryRouterWanProfile } = require('./lib/router-profile');

const dnsQueryRateLimiter = createDnsQueryRateLimiter({ intervalMs: 25 });
const PUBLIC_DIR = path.join(__dirname, 'public');
const APP_VERSION = process.env.DNS_PULSE_VERSION || require('./package.json').version;
const PORT = Number.parseInt(process.env.PORT || '4173', 10);
const HAS_EXPLICIT_PORT = Boolean(process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';
const IS_DESKTOP = process.env.DNS_PULSE_DESKTOP === '1';
const MAX_BODY_BYTES = 24 * 1024;
const MAX_SERVERS = 96;
const MAX_FAMILY_TEST_SERVERS = 128;
const RESOLVE_TIMEOUT_MS = 3000;
const DEFAULT_TIMEOUT_MS = 2000;
const ALLOWED_ATTEMPTS = [1, 3, 5];
const ALLOWED_TIMEOUTS = [1000, 2000, 3000, 5000];
const ALLOWED_CONCURRENCY = [1, 4, 8, 16];
const ALLOWED_MODES = ['both', 'dns', 'ping'];
const ALLOWED_TRANSPORT_MODES = ['fallback', 'independent'];
const SECURE_DNS_PROVIDERS = Object.freeze({
  cloudflare: { name: 'Cloudflare', dohUrl: 'https://cloudflare-dns.com/dns-query', dotHostname: 'one.one.one.one' },
  'cloudflare-threat': { name: 'Cloudflare · malware protection', dohUrl: 'https://security.cloudflare-dns.com/dns-query', dotHostname: 'security.cloudflare-dns.com' },
  'cloudflare-family': { name: 'Cloudflare · family filter', dohUrl: 'https://family.cloudflare-dns.com/dns-query', dotHostname: 'family.cloudflare-dns.com' },
  google: { name: 'Google', dohUrl: 'https://dns.google/dns-query', dotHostname: 'dns.google' },
  quad9: { name: 'Quad9', dohUrl: 'https://dns.quad9.net/dns-query', dotHostname: 'dns.quad9.net' },
  opendns: { name: 'OpenDNS', dohUrl: 'https://dns.opendns.com/dns-query', dotHostname: 'dns.opendns.com' },
  'opendns-family': { name: 'OpenDNS · FamilyShield', dohUrl: 'https://familyshield.opendns.com/dns-query', dotHostname: 'familyshield.opendns.com' },
  adguard: { name: 'AdGuard', dohUrl: 'https://dns.adguard-dns.com/dns-query', dotHostname: 'dns.adguard-dns.com' },
  'adguard-unfiltered': { name: 'AdGuard · unfiltered', dohUrl: 'https://unfiltered.adguard-dns.com/dns-query', dotHostname: 'unfiltered.adguard-dns.com' },
  'adguard-family': { name: 'AdGuard · family protection', dohUrl: 'https://family.adguard-dns.com/dns-query', dotHostname: 'family.adguard-dns.com' },
  yandex: { name: 'Яндекс DNS', dohUrl: 'https://common.dot.dns.yandex.net/dns-query', dotHostname: 'common.dot.dns.yandex.net' },
  'yandex-safe': { name: 'Яндекс DNS · safe mode', dohUrl: 'https://safe.dot.dns.yandex.net/dns-query', dotHostname: 'safe.dot.dns.yandex.net' },
  'yandex-family': { name: 'Яндекс DNS · family mode', dohUrl: 'https://family.dot.dns.yandex.net/dns-query', dotHostname: 'family.dot.dns.yandex.net' },
  cleanbrowsing: { name: 'CleanBrowsing', dohUrl: 'https://doh.cleanbrowsing.org/doh/security-filter/', dotHostname: 'security-filter-dns.cleanbrowsing.org' },
  'cleanbrowsing-family': { name: 'CleanBrowsing · family filter', dohUrl: 'https://doh.cleanbrowsing.org/doh/family-filter/', dotHostname: 'family-filter-dns.cleanbrowsing.org' },
  'cleanbrowsing-adult': { name: 'CleanBrowsing · adult filter', dohUrl: 'https://doh.cleanbrowsing.org/doh/adult-filter/', dotHostname: 'adult-filter-dns.cleanbrowsing.org' },
  comodo: { name: 'Comodo', dohUrl: null, dotHostname: null },
  'comss-one': { name: 'Comss.one DNS', dohUrl: 'https://dns.comss.one/dns-query', dotHostname: 'dns.comss.one' },
  controld: { name: 'Control D · unfiltered', dohUrl: 'https://freedns.controld.com/p0', dotHostname: 'p0.freedns.controld.com' },
  'controld-malware': { name: 'Control D · malware blocking', dohUrl: 'https://freedns.controld.com/p1', dotHostname: 'p1.freedns.controld.com' },
  'controld-ads': { name: 'Control D · malware + ads', dohUrl: 'https://freedns.controld.com/p2', dotHostname: 'p2.freedns.controld.com' },
  'controld-social': { name: 'Control D · social filter', dohUrl: 'https://freedns.controld.com/p3', dotHostname: 'p3.freedns.controld.com' },
  'controld-family': { name: 'Control D · family filter', dohUrl: 'https://freedns.controld.com/family', dotHostname: 'family.freedns.controld.com' },
  'controld-uncensored': { name: 'Control D · uncensored', dohUrl: 'https://freedns.controld.com/uncensored', dotHostname: 'uncensored.freedns.controld.com' },
  dnswatch: { name: 'DNS.WATCH', dohUrl: 'https://resolver2.dns.watch/dns-query', dotHostname: null },
});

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
const PROVIDER_ICON_NAMES = [
  'cloudflare', 'google', 'quad9', 'opendns', 'adguard', 'yandex', 'cleanbrowsing', 'comodo', 'gcore',
  'comss', 'controld', 'alternate-dns', 'neustar', 'dnswatch', 'safesurfer', 'freenom', 'dns',
];
const STATIC_FILES = [
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
  ['/advanced.js', 'advanced.js'],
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

function speedTestEvent(res, payload) {
  if (res.destroyed || res.writableEnded) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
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
  const transportMode = String(input.transportMode ?? 'fallback');
  const warmup = input.warmup === true;
  const cacheProbe = input.cacheProbe === true;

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
  if (!ALLOWED_TRANSPORT_MODES.includes(transportMode)) {
    throw badRequest('Выберите резервный TCP или независимую проверку UDP и TCP.');
  }
  if ((input.warmup != null && typeof input.warmup !== 'boolean')
    || (input.cacheProbe != null && typeof input.cacheProbe !== 'boolean')) {
    throw badRequest('Параметры прогрева и проверки кэша должны быть логическими значениями.');
  }

  return {
    domain,
    recordType,
    attempts,
    timeoutMs,
    adaptiveTimeout: true,
    concurrency,
    mode,
    transportMode,
    warmup,
    cacheProbe,
  };
}

function publicTestSettings(settings) {
  const { cacheMissDomain, ...visible } = settings;
  return visible;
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

async function resolveAddressForFamily(parsed, family) {
  if (parsed.family) {
    if (parsed.family !== family) {
      const error = new Error(`Указанный IP не относится к IPv${family}.`);
      error.code = 'ADDRESS_FAMILY_MISMATCH';
      throw error;
    }
    return parsed.address;
  }
  const records = await withTimeout(
    dns.lookup(parsed.hostname, { family, all: true, verbatim: true }),
    RESOLVE_TIMEOUT_MS,
    `Истекло время определения IPv${family}-адреса DNS-сервера.`
  );
  if (!records.length) {
    const error = new Error(`Для DNS-сервера не найден IPv${family}-адрес.`);
    error.code = 'NO_ADDRESS_FAMILY';
    throw error;
  }
  return records[0].address;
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

function dnsFailure(error, errorCode) {
  return {
    tested: true,
    responded: false,
    resolutionSucceeded: false,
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

function queryDns(address, settings) {
  return dnsQueryRateLimiter().then(() => new Promise((resolve) => {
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
      const result = parseDnsResponse(message, query.id, startedAt, { domain: settings.domain, recordType: settings.recordType });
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
  }));
}

function queryDnsTcp(address, settings) {
  return dnsQueryRateLimiter().then(() => new Promise((resolve) => {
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
    let connected = false;
    let finished = false;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(result);
    };
    timer = setTimeout(() => {
      const error = connected
        ? 'TCP/53: соединение установлено, но DNS-ответ не получен вовремя.'
        : 'TCP/53: соединение не установлено за отведённое время.';
      const errorCode = connected ? 'TCP_RESPONSE_TIMEOUT' : 'TCP_CONNECT_TIMEOUT';
      finish(dnsFailure(error, errorCode));
    }, settings.timeoutMs);

    try {
      socket = net.createConnection({ host: address, port: 53, family });
      socket.setNoDelay(true);
      socket.on('connect', () => {
        connected = true;
        socket.write(frameDnsTcpQuery(query.packet), (error) => {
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
        const result = parseDnsResponse(received.subarray(2, messageLength + 2), query.id, startedAt, { domain: settings.domain, recordType: settings.recordType });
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
  }));
}

function getTlsCertificateDetails(socket) {
  const certificate = socket?.getPeerCertificate?.();
  const validFromMs = certificate?.valid_from ? Date.parse(certificate.valid_from) : NaN;
  const validToMs = certificate?.valid_to ? Date.parse(certificate.valid_to) : NaN;
  const validFrom = Number.isFinite(validFromMs) ? new Date(validFromMs).toISOString() : null;
  const validTo = Number.isFinite(validToMs) ? new Date(validToMs).toISOString() : null;
  const expired = Number.isFinite(validToMs) && validToMs < Date.now();
  const notYetValid = Number.isFinite(validFromMs) && validFromMs > Date.now();
  const authorizationError = socket?.authorizationError ? String(socket.authorizationError) : null;
  return {
    valid: Boolean(socket?.authorized) && !expired && !notYetValid,
    subject: certificate?.subject?.CN || null,
    validFrom,
    validTo,
    daysRemaining: validTo ? Math.floor((validToMs - Date.now()) / 86_400_000) : null,
    expired,
    notYetValid,
    error: authorizationError || (expired ? 'CERTIFICATE_EXPIRED' : (notYetValid ? 'CERTIFICATE_NOT_YET_VALID' : null)),
  };
}

function inspectTlsCertificate(hostname, port, timeoutMs) {
  return new Promise((resolve) => {
    let socket;
    let timer;
    let finished = false;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(result);
    };
    timer = setTimeout(() => finish({ valid: false, error: 'Certificate check timed out.' }), timeoutMs);
    try {
      // Keep an invalid or expired certificate available to the report so its
      // validity dates can still be shown instead of reducing it to a timeout.
      socket = tls.connect({ host: hostname, port, servername: hostname, rejectUnauthorized: false }, () => {
        finish(getTlsCertificateDetails(socket));
      });
      socket.once('error', (error) => finish({ valid: false, error: error.code || error.message || 'TLS error' }));
    } catch (error) {
      finish({ valid: false, error: error.code || error.message || 'TLS error' });
    }
  });
}

async function queryDnsOverHttps(endpoint, settings, { dnssec = false } = {}) {
  const query = makeDnsQuery(settings.domain, settings.recordType, { dnssec });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  const startedAt = process.hrtime.bigint();
  const endpointUrl = new URL(endpoint);
  const certificatePromise = inspectTlsCertificate(endpointUrl.hostname, endpointUrl.port ? Number(endpointUrl.port) : 443, settings.timeoutMs);
  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: { Accept: 'application/dns-message', 'Content-Type': 'application/dns-message' },
      body: query.packet,
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw Object.assign(new Error(`DoH returned HTTP ${response.status}.`), { code: `HTTP_${response.status}` });
    const message = Buffer.from(await response.arrayBuffer());
    const result = parseDnsResponse(message, query.id, startedAt);
    if (!result) throw Object.assign(new Error('DoH returned an invalid DNS message.'), { code: 'INVALID_DNS_RESPONSE' });
    const certificate = await certificatePromise;
    return { ...result, transport: 'doh', certificate };
  } catch (error) {
    controller.abort();
    const certificate = await certificatePromise;
    return {
      ...dnsFailure(error?.name === 'AbortError' ? 'DoH request timed out.' : (error.message || 'DoH request failed.'), error?.name === 'AbortError' ? 'ETIMEDOUT' : (error.code || 'DOH_ERROR')),
      transport: 'doh',
      certificate,
    };
  } finally {
    clearTimeout(timer);
  }
}

function queryDnsOverTls(hostname, settings) {
  return new Promise((resolve) => {
    let query;
    try {
      query = makeDnsQuery(settings.domain, settings.recordType);
    } catch (error) {
      resolve({ ...dnsFailure(error.message, 'INVALID_QUERY'), transport: 'dot' });
      return;
    }
    const startedAt = process.hrtime.bigint();
    let socket;
    let timer;
    let received = Buffer.alloc(0);
    let finished = false;
    let certificate = null;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve({ ...result, transport: 'dot', certificate });
    };
    timer = setTimeout(() => finish(dnsFailure('DoT request timed out.', 'ETIMEDOUT')), settings.timeoutMs);
    try {
      socket = tls.connect({ host: hostname, port: 853, servername: hostname, rejectUnauthorized: false });
      socket.once('secureConnect', () => {
        certificate = getTlsCertificateDetails(socket);
        if (!certificate.valid) {
          finish(dnsFailure(certificate.error || 'The DoT certificate is not valid.', 'TLS_CERTIFICATE_INVALID'));
          return;
        }
        socket.write(frameDnsTcpQuery(query.packet));
      });
      socket.on('data', (chunk) => {
        received = Buffer.concat([received, chunk]);
        if (received.length < 2) return;
        const messageLength = received.readUInt16BE(0);
        if (received.length < messageLength + 2) return;
        const result = parseDnsResponse(received.subarray(2, messageLength + 2), query.id, startedAt);
        if (result) finish(result);
      });
      socket.once('error', (error) => {
        certificate = { valid: false, error: error.code || error.message || 'TLS error' };
        finish(dnsFailure(error.message || 'DoT connection failed.', error.code || 'DOT_ERROR'));
      });
    } catch (error) {
      certificate = { valid: false, error: error.code || error.message || 'TLS error' };
      finish(dnsFailure(error.message || 'DoT connection failed.', error.code || 'DOT_ERROR'));
    }
  });
}

async function runSecureDnsChecks(providerIds, settings) {
  const selected = [...new Set(providerIds)].filter((id) => Object.hasOwn(SECURE_DNS_PROVIDERS, id));
  return mapLimit(selected, 4, async (id) => {
    const provider = SECURE_DNS_PROVIDERS[id];
    const [doh, dot] = await Promise.all([
      provider.dohUrl
        ? queryDnsOverHttps(provider.dohUrl, settings)
        : Promise.resolve({ tested: false, supported: false, responded: false, transport: 'doh' }),
      provider.dotHostname
        ? queryDnsOverTls(provider.dotHostname, settings)
        : Promise.resolve({ tested: false, supported: false, responded: false, transport: 'dot' }),
    ]);
    return { providerId: id, name: provider.name, doh: { supported: Boolean(provider.dohUrl), ...doh }, dot: { supported: Boolean(provider.dotHostname), ...dot } };
  });
}

async function runDnssecTest(settings) {
  const endpoint = 'https://cloudflare-dns.com/dns-query';
  const [selectedDomain, secureControl, bogusControl] = await Promise.all([
    queryDnsOverHttps(endpoint, { ...settings, dnssec: true }, { dnssec: true }),
    queryDnsOverHttps(endpoint, { ...settings, domain: 'cloudflare.com', recordType: 'A' }, { dnssec: true }),
    queryDnsOverHttps(endpoint, { ...settings, domain: 'dnssec-failed.org', recordType: 'A' }, { dnssec: true }),
  ]);
  const secureControlAuthenticated = Boolean(secureControl.responded && secureControl.rcode === 0 && secureControl.authenticatedData);
  const bogusDomainRejected = Boolean(bogusControl.responded && bogusControl.rcode === 2);
  return {
    checkedAt: new Date().toISOString(),
    domain: settings.domain,
    resolver: 'Cloudflare DoH',
    selectedDomain: { responded: selectedDomain.responded, truncated: selectedDomain.truncated, rcode: selectedDomain.rcode, rcodeName: selectedDomain.rcodeName, authenticatedData: selectedDomain.authenticatedData, answerCount: selectedDomain.answerCount, error: selectedDomain.error },
    secureControl: { responded: secureControl.responded, rcode: secureControl.rcode, authenticatedData: secureControlAuthenticated, error: secureControl.error },
    bogusControl: { responded: bogusControl.responded, rcode: bogusControl.rcode, rejected: bogusDomainRejected, error: bogusControl.error },
    resolverValidatesDnssec: secureControlAuthenticated && bogusDomainRejected,
  };
}

function runRouteTrace(address, timeoutMs = 14_000) {
  return new Promise((resolve) => {
    const isWindows = process.platform === 'win32';
    const isIpv6 = net.isIP(address) === 6;
    const candidates = isWindows
      ? [['tracert.exe', ['-d', ...(isIpv6 ? ['-6'] : []), '-h', '10', '-w', '900', address]]]
      : [['traceroute', ['-n', ...(isIpv6 ? ['-6'] : []), '-m', '10', '-w', '1', address]], ['tracepath', [...(isIpv6 ? ['-6'] : []), '-n', '-m', '10', address]]];
    const startedAt = Date.now();
    const runCandidate = (index) => {
      const [command, args] = candidates[index];
      execFile(command, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 64 * 1024, encoding: 'utf8' }, (error, stdout = '', stderr = '') => {
        const output = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim().slice(0, 6000);
        if (error?.code === 'ENOENT' && index + 1 < candidates.length) {
          runCandidate(index + 1);
          return;
        }
        resolve({
          available: Boolean(output) || !error,
          command,
          output: output || error?.message || 'Traceroute utility is unavailable.',
          error: error && error.code !== 1 ? error.code || error.message : null,
          durationMs: Date.now() - startedAt,
        });
      });
    };
    runCandidate(0);
  });
}

async function makeRouteTrace(value) {
  let parsed;
  try {
    parsed = normalizeAddress(value);
  } catch (error) {
    throw badRequest(error.message || 'Укажите корректный адрес DNS-сервера.');
  }
  let address;
  try {
    address = await resolveAddress(parsed);
  } catch (error) {
    return {
      target: parsed.address,
      address: null,
      available: false,
      command: null,
      output: error.message || 'Не удалось определить IP-адрес цели трассировки.',
      error: error.code || 'RESOLVE_FAILED',
      durationMs: null,
    };
  }
  return { target: parsed.address, address, ...await runRouteTrace(address) };
}

async function probeResolverFamily(entry, settings) {
  const family = entry.family;
  if (entry.validationError) {
    return { name: entry.name, address: entry.address, family, ip: null, error: entry.validationError, a: null, aaaa: null };
  }
  if (isFamilyRouteAvailable(settings.routeAvailability, family) === false) {
    const error = `Для IPv${family} на этом устройстве не обнаружен маршрут по умолчанию; проверка пропущена.`;
    const skipped = { tested: true, skipped: true, family, responded: false, resolutionSucceeded: false, ms: null, errorCode: 'NO_ROUTE_FOR_FAMILY', error };
    return { name: entry.name, address: entry.address, family, ip: null, error: null, routeAvailable: false, a: skipped, aaaa: skipped };
  }
  try {
    const resolverAddress = await resolveAddressForFamily(entry.parsed, family);
    const [a, aaaa] = await Promise.all([
      queryDnsWithTcpFallback(resolverAddress, { ...settings, recordType: 'A' }),
      queryDnsWithTcpFallback(resolverAddress, { ...settings, recordType: 'AAAA' }),
    ]);
    return { name: entry.name, address: entry.address, family, ip: resolverAddress, error: null, a, aaaa };
  } catch (error) {
    return {
      name: entry.name,
      address: entry.address,
      family,
      ip: null,
      error: error.message || 'Не удалось определить адрес DNS-сервера для выбранного семейства IP.',
      errorCode: error.code || 'RESOLVE_FAILED',
      a: null,
      aaaa: null,
    };
  }
}

async function discoverRouteAvailability(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const profile = await getActiveNetworkInterface();
  return getRouteFamilyAvailability(profile);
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

async function queryDnsRepeated(address, settings, query = queryDns, transport = 'udp') {
  const measurements = [];
  const adaptiveTimeout = settings.adaptiveTimeout !== false;
  let retryCount = 0;
  let networkQueries = 0;
  let effectiveTimeoutMs = settings.timeoutMs;
  let warmup = { attempted: false, responded: false, ms: null, rcode: null, errorCode: null };

  if (transport === 'udp' && settings.warmup) {
    const result = await query(address, { ...settings, warmup: false, cacheProbe: false, timeoutMs: settings.timeoutMs });
    networkQueries += 1;
    warmup = {
      attempted: true,
      responded: Boolean(result?.responded),
      ms: Number.isFinite(result?.ms) ? result.ms : null,
      rcode: Number.isInteger(result?.rcode) ? result.rcode : null,
      errorCode: result?.errorCode || null,
    };
  }

  for (let sample = 0; sample < settings.attempts; sample += 1) {
    let timeoutMs = getAdaptiveDnsTimeoutMs(address, transport, settings.timeoutMs, adaptiveTimeout);
    let measurement = null;
    while (true) {
      effectiveTimeoutMs = Math.max(effectiveTimeoutMs, timeoutMs);
      measurement = await query(address, { ...settings, warmup: false, cacheProbe: false, timeoutMs });
      networkQueries += 1;
      if (measurement?.responded && Number.isFinite(measurement.ms)) {
        rememberResolverLatency(address, transport, measurement.ms);
      }
      if (!isRetryableDnsFailure(measurement) || retryCount >= MAX_TRANSIENT_RETRIES) break;
      retryCount += 1;
      const delayMs = getDnsRetryDelayMs(retryCount);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      timeoutMs = increaseAdaptiveDnsTimeoutMs(timeoutMs, adaptiveTimeout);
    }
    measurements.push(measurement || dnsFailure('Нет DNS-ответа.', 'TIMEOUT'));
  }

  const responses = measurements.filter((measurement) => measurement.responded);
  const times = responses.map((measurement) => measurement.ms).filter(Number.isFinite);
  const sortedTimes = [...times].sort((a, b) => a - b);
  const p95Ms = sortedTimes.length ? sortedTimes[Math.min(sortedTimes.length - 1, Math.ceil(sortedTimes.length * 0.95) - 1)] : null;
  const isSuccessfulResolution = (measurement) => measurement?.responded === true
    && !measurement.truncated
    && measurement.rcode === 0
    && (measurement.resolutionSucceeded === true
      || (measurement.resolutionSucceeded == null && Number.isInteger(measurement.answerCount) && measurement.answerCount > 0));
  const successfulResolution = responses.find(isSuccessfulResolution);
  const successful = successfulResolution || responses.find((measurement) => measurement.rcode === 0 && !measurement.truncated);
  const outcomeCounts = {};
  for (const measurement of measurements) {
    const outcome = !measurement?.responded
      ? String(measurement?.errorCode || 'NO_REPLY').toUpperCase()
      : (measurement.truncated
        ? 'TRUNCATED'
        : (measurement.rcode !== 0
          ? String(measurement.rcodeName || `RCODE_${measurement.rcode}`).toUpperCase()
          : (isSuccessfulResolution(measurement) ? 'RESOLVED' : 'NOERROR_NO_RECORDS')));
    outcomeCounts[outcome] = (outcomeCounts[outcome] || 0) + 1;
  }
  const outcomeNames = Object.keys(outcomeCounts);
  const resolutionSucceeded = measurements.length === settings.attempts
    && measurements.every(isSuccessfulResolution);
  const mixedResults = outcomeNames.length > 1;
  const lastCompleteResponse = [...responses].reverse().find((measurement) => !measurement.truncated);
  const lastResponse = lastCompleteResponse || responses[responses.length - 1];
  const selectedResponse = successful || lastResponse;
  const answerMap = new Map();
  for (const measurement of responses) {
    for (const answer of measurement.answers || []) {
      answerMap.set(`${answer.name}|${answer.type}|${answer.data}`, answer);
    }
  }
  return {
    tested: true,
    responded: responses.length > 0,
    resolutionSucceeded,
    mixedResults,
    replyOutcomes: outcomeCounts,
    ms: median(times),
    minMs: times.length ? Math.min(...times) : null,
    maxMs: times.length ? Math.max(...times) : null,
    p95Ms,
    jitterMs: times.length > 1 ? Math.max(...times) - Math.min(...times) : null,
    samplesMs: times,
    answerCount: selectedResponse?.answerCount ?? 0,
    answers: [...answerMap.values()],
    authenticatedData: Boolean(selectedResponse?.authenticatedData),
    truncated: Boolean(selectedResponse?.truncated),
    replies: responses.length,
    attempts: settings.attempts,
    retryCount,
    networkQueries,
    effectiveTimeoutMs,
    warmup,
    transport,
    rcode: successful?.rcode ?? lastResponse?.rcode ?? null,
    rcodeName: successful?.rcodeName ?? lastResponse?.rcodeName ?? null,
    errorCode: selectedResponse?.rcode === 0 ? null : (selectedResponse?.errorCode || measurements.at(-1)?.errorCode || 'TIMEOUT'),
    error: selectedResponse?.rcode === 0 ? null : (selectedResponse?.error || measurements.at(-1)?.error || 'Нет DNS-ответа'),
  };
}

async function queryDnsWithTcpFallback(address, settings) {
  const udp = await queryDnsRepeated(address, settings, queryDns, 'udp');
  if (settings.transportMode === 'independent') {
    const tcp = await queryDnsRepeated(address, { ...settings, warmup: false }, queryDnsTcp, 'tcp');
    const complete = [udp, tcp].filter((measurement) => measurement.responded && !measurement.truncated);
    const best = complete.find((measurement) => measurement.rcode === 0)
      || complete.find((measurement) => measurement.rcode === 3)
      || complete[0]
      || (udp.responded ? udp : (tcp.responded ? tcp : udp));
    const bothComplete = udp.responded && !udp.truncated && tcp.responded && !tcp.truncated;
    const transportInconsistent = Boolean(
      udp.responded !== tcp.responded
      || Boolean(udp.truncated) !== Boolean(tcp.truncated)
      || (bothComplete && (
        udp.resolutionSucceeded !== tcp.resolutionSucceeded
        || udp.rcode !== tcp.rcode
      ))
    );
    return {
      ...best,
      responded: Boolean(udp.responded || tcp.responded),
      resolutionSucceeded: Boolean(best.resolutionSucceeded && !transportInconsistent),
      mixedResults: Boolean(udp.mixedResults || tcp.mixedResults || best.mixedResults || transportInconsistent),
      transportInconsistent,
      transport: best.transport,
      transportMode: 'independent',
      transportChecks: { udp, tcp },
      retryCount: (udp.retryCount || 0) + (tcp.retryCount || 0),
      networkQueries: (udp.networkQueries || 0) + (tcp.networkQueries || 0),
      effectiveTimeoutMs: Math.max(udp.effectiveTimeoutMs || 0, tcp.effectiveTimeoutMs || 0),
      warmup: udp.warmup,
    };
  }
  if (udp.responded && !udp.truncated) return udp;
  const tcp = await queryDnsRepeated(address, { ...settings, warmup: false }, queryDnsTcp, 'tcp');
  const fallbackReason = udp.truncated ? 'TRUNCATED_RESPONSE' : 'NO_UDP_RESPONSE';
  const summarizeTransport = (measurement) => ({
    tested: true,
    responded: Boolean(measurement?.responded),
    resolutionSucceeded: Boolean(measurement?.resolutionSucceeded),
    mixedResults: Boolean(measurement?.mixedResults),
    truncated: Boolean(measurement?.truncated),
    transport: measurement?.transport || null,
    ms: Number.isFinite(measurement?.ms) ? measurement.ms : null,
    minMs: Number.isFinite(measurement?.minMs) ? measurement.minMs : null,
    maxMs: Number.isFinite(measurement?.maxMs) ? measurement.maxMs : null,
    p95Ms: Number.isFinite(measurement?.p95Ms) ? measurement.p95Ms : null,
    samplesMs: Array.isArray(measurement?.samplesMs) ? measurement.samplesMs : [],
    answers: Array.isArray(measurement?.answers) ? measurement.answers : [],
    rcode: Number.isInteger(measurement?.rcode) ? measurement.rcode : null,
    rcodeName: measurement?.rcodeName || null,
    answerCount: Number.isInteger(measurement?.answerCount) ? measurement.answerCount : null,
    replies: Number.isInteger(measurement?.replies) ? measurement.replies : null,
    attempts: Number.isInteger(measurement?.attempts) ? measurement.attempts : null,
    retryCount: Number.isFinite(measurement?.retryCount) ? measurement.retryCount : 0,
    networkQueries: Number.isFinite(measurement?.networkQueries) ? measurement.networkQueries : null,
    effectiveTimeoutMs: Number.isFinite(measurement?.effectiveTimeoutMs) ? measurement.effectiveTimeoutMs : null,
    replyOutcomes: measurement?.replyOutcomes || null,
    errorCode: measurement?.errorCode || null,
    error: measurement?.error || null,
  });
  if (tcp.responded) {
    return {
      ...tcp,
      udpFallback: { ...summarizeTransport(udp), reason: fallbackReason },
      warmup: udp.warmup,
      retryCount: (udp.retryCount || 0) + (tcp.retryCount || 0),
      networkQueries: (udp.networkQueries || 0) + (tcp.networkQueries || 0),
      effectiveTimeoutMs: Math.max(udp.effectiveTimeoutMs || 0, tcp.effectiveTimeoutMs || 0),
    };
  }
  return {
    ...udp,
    tcpFallback: { ...summarizeTransport(tcp), reason: fallbackReason },
    warmup: udp.warmup,
    retryCount: (udp.retryCount || 0) + (tcp.retryCount || 0),
    networkQueries: (udp.networkQueries || 0) + (tcp.networkQueries || 0),
    effectiveTimeoutMs: Math.max(udp.effectiveTimeoutMs || 0, tcp.effectiveTimeoutMs || 0),
  };
}

function makeRouteUnavailableMetric(kind, family) {
  const error = `Для IPv${family} на этом устройстве не обнаружен маршрут по умолчанию; проверка пропущена.`;
  return kind === 'ping'
    ? { tested: true, skipped: true, family, reachable: false, ms: null, replies: 0, errorCode: 'NO_ROUTE_FOR_FAMILY', error }
    : { tested: true, skipped: true, family, responded: false, resolutionSucceeded: false, ms: null, replies: 0, errorCode: 'NO_ROUTE_FOR_FAMILY', error };
}

function summarizeCacheProbe(result) {
  return {
    responded: Boolean(result?.responded),
    resolutionSucceeded: Boolean(result?.resolutionSucceeded),
    mixedResults: Boolean(result?.mixedResults),
    transportInconsistent: Boolean(result?.transportInconsistent),
    replyOutcomes: result?.replyOutcomes || null,
    ms: Number.isFinite(result?.ms) ? result.ms : null,
    p95Ms: Number.isFinite(result?.p95Ms) ? result.p95Ms : null,
    samplesMs: Array.isArray(result?.samplesMs) ? result.samplesMs : [],
    rcode: Number.isInteger(result?.rcode) ? result.rcode : null,
    rcodeName: result?.rcodeName || null,
    answerCount: Number.isInteger(result?.answerCount) ? result.answerCount : null,
    truncated: Boolean(result?.truncated),
    transport: result?.transport || null,
    transportMode: result?.transportMode || null,
    retryCount: Number.isFinite(result?.retryCount) ? result.retryCount : 0,
    errorCode: result?.errorCode || null,
    ...(result?.transportChecks ? {
      transportChecks: {
        udp: summarizeCacheProbe(result.transportChecks.udp),
        tcp: summarizeCacheProbe(result.transportChecks.tcp),
      },
    } : {}),
  };
}

async function probeServer(entry, settings) {
  const base = {
    name: entry.name,
    address: entry.address,
    ip: null,
    family: null,
    ping: { tested: false, reachable: false, ms: null, minMs: null, maxMs: null, replies: 0, attempts: settings.attempts, display: null, error: null },
    dns: { tested: false, responded: false, resolutionSucceeded: false, ms: null, minMs: null, maxMs: null, samplesMs: [], jitterMs: null, replies: 0, attempts: settings.attempts, transport: null, rcode: null, rcodeName: null, error: null },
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
  const routeAvailable = isFamilyRouteAvailable(settings.routeAvailability, family);
  if (routeAvailable === false) {
    return {
      ...base,
      ip,
      family,
      routeAvailable: false,
      ping: settings.mode === 'dns' ? base.ping : makeRouteUnavailableMetric('ping', family),
      dns: settings.mode === 'ping' ? base.dns : makeRouteUnavailableMetric('dns', family),
    };
  }

  const pingTask = settings.mode === 'dns'
    ? Promise.resolve(base.ping)
    : pingHost(ip, settings);
  const dnsTask = settings.mode === 'ping'
    ? Promise.resolve(base.dns)
    : queryDnsWithTcpFallback(ip, settings);
  const [ping, initialDnsResult] = await Promise.all([pingTask, dnsTask]);
  let dnsResult = initialDnsResult;
  if (settings.cacheProbe && settings.mode !== 'ping') {
    const missDomain = createCacheMissDomain(settings.domain);
    if (missDomain) {
      const cacheMiss = await queryDnsWithTcpFallback(ip, {
        ...settings,
        domain: missDomain,
        attempts: 1,
        warmup: false,
        cacheProbe: false,
      });
      dnsResult = {
        ...initialDnsResult,
        cacheComparison: {
          domain: missDomain,
          cacheHit: summarizeCacheProbe(initialDnsResult),
          cacheMiss: summarizeCacheProbe(cacheMiss),
        },
      };
    } else {
      dnsResult = {
        ...initialDnsResult,
        cacheComparison: { errorCode: 'CACHE_PROBE_NAME_TOO_LONG', cacheHit: summarizeCacheProbe(initialDnsResult), cacheMiss: null },
      };
    }
  }
  return { ...base, ip, family, routeAvailable: routeAvailable === null ? null : true, ping, dns: dnsResult };
}

function estimateDnsProbeBudgetMs(settings) {
  if (settings.mode === 'ping') return 0;
  const timeoutMs = settings.adaptiveTimeout ? MAX_ADAPTIVE_TIMEOUT_MS : settings.timeoutMs;
  const warmupCount = settings.warmup ? 1 : 0;
  const perTransportMs = ((settings.attempts || 1) + MAX_TRANSIENT_RETRIES + warmupCount) * timeoutMs + 700;
  const comparisonCount = settings.cacheProbe ? 2 : 1;
  return perTransportMs * 2 * comparisonCount;
}

function estimateProbeDeadlineMs(entry, settings) {
  const resolveBudgetMs = entry?.parsed?.family ? 0 : RESOLVE_TIMEOUT_MS;
  const dnsBudgetMs = estimateDnsProbeBudgetMs(settings);
  const pingBudgetMs = settings.mode === 'dns' ? 0 : (settings.timeoutMs * settings.attempts) + 1000;
  return resolveBudgetMs + Math.max(dnsBudgetMs, pingBudgetMs) + 750;
}

function estimateStreamTestTimeoutMs(entries, settings) {
  const perServerBudgets = entries.map((entry) => estimateProbeDeadlineMs(entry, settings));
  const sequentialWorstCaseMs = perServerBudgets.reduce((total, budget) => total + budget, 0);
  const requestAndRouteAllowanceMs = 30_000;
  const maximumMs = 6 * 60 * 60 * 1000;
  return Math.min(maximumMs, Math.max(10_000, sequentialWorstCaseMs + requestAndRouteAllowanceMs));
}

async function probeServerSafely(entry, settings) {
  const deadlineMs = estimateProbeDeadlineMs(entry, settings);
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

async function mapLimitAdaptive(items, maximum, mapper, onResult = () => {}, timeoutMs = DEFAULT_TIMEOUT_MS, mode = 'both') {
  const maxConcurrency = Math.max(1, Math.min(Math.floor(maximum) || 1, items.length || 1));
  let concurrency = mode === 'ping' ? maxConcurrency : Math.min(maxConcurrency, 4);
  let nextIndex = 0;
  let maxConcurrencyUsed = 0;
  const results = new Array(items.length);
  const concurrencyHistory = [];
  while (nextIndex < items.length) {
    const startIndex = nextIndex;
    const batchSize = Math.min(concurrency, items.length - startIndex);
    const batch = await Promise.all(items.slice(startIndex, startIndex + batchSize).map(async (item, offset) => ({
      index: startIndex + offset,
      result: await mapper(item, startIndex + offset),
    })));
    for (const entry of batch) {
      results[entry.index] = entry.result;
      onResult(entry.result, entry.index);
    }
    nextIndex += batch.length;
    const nextConcurrency = mode === 'ping'
      ? maxConcurrency
      : nextAdaptiveConcurrency(concurrency, maxConcurrency, batch.map((entry) => entry.result), timeoutMs);
    concurrencyHistory.push({ from: startIndex, count: batch.length, used: batch.length, limit: concurrency, next: nextConcurrency });
    maxConcurrencyUsed = Math.max(maxConcurrencyUsed, batch.length);
    concurrency = Math.max(1, nextConcurrency);
  }
  return { results, concurrencyHistory, maxConcurrencyUsed };
}

async function streamTestResults(res, entries, settings) {
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Accel-Buffering': 'no',
    'X-DNS-Pulse-Test-Timeout-Ms': String(estimateStreamTestTimeoutMs(entries, settings)),
  });
  const startedAt = Date.now();
  writeNdjson(res, { type: 'start', total: entries.length });
  const concurrency = await mapLimitAdaptive(
    entries,
    settings.concurrency,
    (entry) => probeServerSafely(entry, settings),
    (result, index) => writeNdjson(res, { type: 'result', index, result }),
    settings.timeoutMs,
    settings.mode,
  );
  if (res.destroyed || res.writableEnded) return;
  writeNdjson(res, {
    type: 'done',
    settings: publicTestSettings(settings),
    concurrencyHistory: concurrency.concurrencyHistory,
    maxConcurrencyUsed: concurrency.maxConcurrencyUsed,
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
      const identitySettings = {
        domain: 'whoami.akamai.net',
        recordType: 'A',
        attempts: 1,
        timeoutMs: Math.min(settings.timeoutMs, 2000),
        adaptiveTimeout: false,
        transportMode: 'fallback',
        warmup: false,
        cacheProbe: false,
      };
      const [udp, tcp, ping, identity] = await Promise.all([
        queryDns(target.address, settings),
        queryDnsTcp(target.address, settings),
        pingHost(target.address, settings),
        queryDns(target.address, identitySettings),
      ]);
      const identityAddresses = [...new Set((identity.answers || [])
        .filter((answer) => answer.type === 'A' && isPublicIpv4(answer.data))
        .map((answer) => answer.data))];
      return {
        address: target.local ? null : target.address,
        local: target.local,
        role: target.role,
        udp,
        tcp,
        ping,
        resolverIdentity: { ...identity, identityAddresses },
      };
    })),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    settings: { domain: settings.domain, recordType: settings.recordType, timeoutMs: settings.timeoutMs },
    systemDnsServers,
    systemLookup,
    upstreamResolver,
    resolverPath: summarizeResolverPath(probes),
    probes,
  };
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/info' && req.method === 'GET') {
    json(res, 200, { version: APP_VERSION });
    return;
  }

  if (pathname === '/api/network-profile' && req.method === 'GET') {
    const [upstreamResolver, networkInterface] = await Promise.all([
      discoverUpstreamResolvers(),
      getActiveNetworkInterface(),
    ]);
    json(res, 200, {
      checkedAt: new Date().toISOString(),
      systemDnsServers: getSystemDnsServers(),
      upstreamResolver,
      networkInterface,
      routes: networkInterface?.routes || null,
      alternateInterfaces: networkInterface?.alternateInterfaces || [],
    });
    return;
  }

  if (pathname === '/api/router-profile' && req.method === 'POST') {
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Передайте параметры локального TR-064 API.');
    try {
      const profile = await queryRouterWanProfile(body);
      json(res, 200, profile);
    } catch (error) {
      const code = error?.message || 'ROUTER_REQUEST_FAILED';
      const validationError = ['INVALID_ROUTER_HOST', 'ROUTER_HOST_MUST_BE_LOCAL', 'ROUTER_HOST_LOOKUP_FAILED', 'INVALID_ROUTER_PROTOCOL', 'INVALID_ROUTER_PORT', 'ROUTER_AUTH_REQUIRED'].includes(code);
      json(res, validationError ? 400 : 502, { error: getRouterErrorMessage(code), code });
    }
    return;
  }

  if (pathname === '/api/diagnostics' && req.method === 'POST') {
    const body = await readJson(req);
    const settings = normalizeDiagnosticSettings(body);
    json(res, 200, await runNetworkDiagnostics(settings));
    return;
  }

  if (pathname === '/api/address-family-test' && req.method === 'POST') {
    const body = await readJson(req);
    if (!Array.isArray(body.servers) || body.servers.length === 0 || body.servers.length > MAX_FAMILY_TEST_SERVERS) {
      throw badRequest(`Передайте от 1 до ${MAX_FAMILY_TEST_SERVERS} DNS-адресов для IPv4/IPv6-проверки.`);
    }
    const inputSettings = body.settings && typeof body.settings === 'object' ? body.settings : body;
    const settings = normalizeTestSettings({ ...inputSettings, recordType: 'A', attempts: 1, mode: 'dns' });
    const entries = body.servers.map((server, index) => {
      const family = Number(server?.family);
      if (family !== 4 && family !== 6) throw badRequest('Для каждого DNS-сервера укажите семейство IPv4 или IPv6.');
      return { ...makeEntry(server, index), family };
    });
    const routeAvailability = await discoverRouteAvailability(entries);
    const testSettings = { ...settings, routeAvailability };
    const startedAt = Date.now();
    const results = await mapLimit(entries, settings.concurrency, (entry) => probeResolverFamily(entry, testSettings));
    json(res, 200, {
      checkedAt: new Date().toISOString(),
      settings: { domain: settings.domain, timeoutMs: settings.timeoutMs, routeAvailability },
      durationMs: Date.now() - startedAt,
      results,
    });
    return;
  }

  if (pathname === '/api/speed-test/servers' && req.method === 'POST') {
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('Передайте объект с координатами приблизительного местоположения.');
    }
    const location = body.location == null ? null : normalizeSpeedTestLocation(body.location);
    if (body.location != null && !location) {
      throw badRequest('Координаты местоположения должны быть широтой от −90 до 90 и долготой от −180 до 180.');
    }
    let ipFamily;
    try { ipFamily = normalizeSpeedTestIpFamily(body.ipFamily); } catch { throw badRequest('Выберите автоматическое определение, IPv4 или IPv6.'); }
    const servers = await getAvailableSpeedTestServers({ location, ipFamily });
    json(res, 200, {
      checkedAt: new Date().toISOString(),
      ipFamily,
      ordering: location ? 'approximate-distance' : 'http-response-time',
      nearestAvailableServerId: servers[0]?.id || null,
      servers,
    });
    return;
  }

  if (pathname === '/api/speed-test/stream' && req.method === 'POST') {
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('Передайте параметры теста скорости в формате JSON.');
    }
    const location = body.location == null ? null : normalizeSpeedTestLocation(body.location);
    if (body.location != null && !location) {
      throw badRequest('Координаты местоположения должны быть широтой от −90 до 90 и долготой от −180 до 180.');
    }
    let selectedServerId;
    try {
      selectedServerId = normalizeSelectedSpeedServerId(body.selectedServerId);
    } catch {
      throw badRequest('Выберите тестовый узел из списка доступных серверов или режим «Автоматически».');
    }
    let ipFamily;
    let streamCount;
    let maxDataMb;
    try {
      ipFamily = normalizeSpeedTestIpFamily(body.ipFamily);
      streamCount = normalizeSpeedTestStreamCount(body.streamCount);
      maxDataMb = normalizeSpeedTestDataLimitMb(body.maxDataMb);
    } catch (error) {
      const message = error.message === 'INVALID_SPEED_TEST_IP_FAMILY'
        ? 'Выберите автоматическое определение, IPv4 или IPv6.'
        : (error.message === 'INVALID_SPEED_TEST_STREAM_COUNT'
          ? 'Количество потоков должно быть 1, 4 или 8.'
          : 'Лимит данных должен быть 25, 100 или 360 МБ.');
      throw badRequest(message);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });
    res.flushHeaders?.();
    speedTestEvent(res, { type: 'progress', phase: 'starting' });
    try {
      const result = await runInternetSpeedTest({
        pingImpl: pingHost,
        location,
        selectedServerId,
        ipFamily,
        streamCount,
        maxDataMb,
        onProgress: (progress) => speedTestEvent(res, { type: 'progress', ...progress }),
      });
      speedTestEvent(res, { type: 'result', result });
    } catch (error) {
      speedTestEvent(res, {
        type: 'error',
        error: error.status ? error.message : 'Внутренняя ошибка сервера.',
        code: error.code || null,
        status: error.status || 500,
      });
    }
    res.end();
    return;
  }

  if (pathname === '/api/speed-test' && req.method === 'POST') {
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('Передайте параметры теста скорости в формате JSON.');
    }
    const location = body.location == null ? null : normalizeSpeedTestLocation(body.location);
    if (body.location != null && !location) {
      throw badRequest('Координаты местоположения должны быть широтой от −90 до 90 и долготой от −180 до 180.');
    }
    let selectedServerId;
    try {
      selectedServerId = normalizeSelectedSpeedServerId(body.selectedServerId);
    } catch {
      throw badRequest('Выберите тестовый узел из списка доступных серверов или режим «Автоматически».');
    }
    let ipFamily;
    let streamCount;
    let maxDataMb;
    try {
      ipFamily = normalizeSpeedTestIpFamily(body.ipFamily);
      streamCount = normalizeSpeedTestStreamCount(body.streamCount);
      maxDataMb = normalizeSpeedTestDataLimitMb(body.maxDataMb);
    } catch (error) {
      const message = error.message === 'INVALID_SPEED_TEST_IP_FAMILY'
        ? 'Выберите автоматическое определение, IPv4 или IPv6.'
        : (error.message === 'INVALID_SPEED_TEST_STREAM_COUNT'
          ? 'Количество потоков должно быть 1, 4 или 8.'
          : 'Лимит данных должен быть 25, 100 или 360 МБ.');
      throw badRequest(message);
    }
    const result = await runInternetSpeedTest({ pingImpl: pingHost, location, selectedServerId, ipFamily, streamCount, maxDataMb });
    json(res, 200, result);
    return;
  }

  if (pathname === '/api/secure-dns-test' && req.method === 'POST') {
    const body = await readJson(req);
    if (!Array.isArray(body.providerIds) || body.providerIds.length > Object.keys(SECURE_DNS_PROVIDERS).length) {
      throw badRequest('Выберите DNS-провайдеры для проверки DoH/DoT.');
    }
    const providerIds = [...new Set(body.providerIds)].filter((id) => typeof id === 'string' && Object.hasOwn(SECURE_DNS_PROVIDERS, id));
    if (!providerIds.length) throw badRequest('Не выбраны поддерживаемые DNS-провайдеры.');
    const settings = normalizeTestSettings({ ...body, attempts: 1, concurrency: 4, mode: 'dns' });
    json(res, 200, {
      checkedAt: new Date().toISOString(),
      domain: settings.domain,
      recordType: settings.recordType,
      providers: await runSecureDnsChecks(providerIds, settings),
    });
    return;
  }

  if (pathname === '/api/dnssec-test' && req.method === 'POST') {
    const body = await readJson(req);
    const settings = normalizeTestSettings({ ...body, attempts: 1, concurrency: 1, mode: 'dns' });
    json(res, 200, await runDnssecTest(settings));
    return;
  }

  if (pathname === '/api/route-trace' && req.method === 'POST') {
    const body = await readJson(req);
    if (typeof body.address !== 'string' || body.address.length > 253) throw badRequest('Укажите адрес DNS-сервера.');
    const trace = await makeRouteTrace(body.address.trim());
    json(res, 200, trace);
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
    const routeAvailability = await discoverRouteAvailability(entries);
    const testSettings = { ...settings, routeAvailability };
    if (body.stream === true) {
      await streamTestResults(res, entries, testSettings);
      return;
    }
    const startedAt = Date.now();
    const concurrency = await mapLimitAdaptive(
      entries,
      settings.concurrency,
      (entry) => probeServerSafely(entry, testSettings),
      () => {},
      settings.timeoutMs,
      settings.mode,
    );
    json(res, 200, {
      results: concurrency.results,
      settings: publicTestSettings(testSettings),
      concurrencyHistory: concurrency.concurrencyHistory,
      maxConcurrencyUsed: concurrency.maxConcurrencyUsed,
      durationMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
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
