'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const dns = require('node:dns').promises;
const dgram = require('node:dgram');
const { execFile } = require('node:child_process');
const { domainToASCII } = require('node:url');
const { randomInt } = require('node:crypto');

const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number.parseInt(process.env.PORT || '4173', 10);
const HAS_EXPLICIT_PORT = Boolean(process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY_BYTES = 24 * 1024;
const MAX_SERVERS = 32;
const RESOLVE_TIMEOUT_MS = 3000;
const ICMP_TIMEOUT_MS = 1800;
const DNS_TIMEOUT_MS = 1600;
const DNS_TEST_NAME = 'example.com';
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

// Read the three known UI files once. This also keeps them accessible from the
// read-only snapshot filesystem inside the packaged Windows executable.
const STATIC_ASSETS = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
].map(([route, fileName]) => {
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

function withTimeout(promise, timeoutMs, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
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

function getPingArguments(address) {
  const family = net.isIP(address);
  if (process.platform === 'win32') {
    return [...(family === 6 ? ['-6'] : []), '-n', '1', '-w', String(ICMP_TIMEOUT_MS), address];
  }
  if (process.platform === 'darwin' || process.platform === 'freebsd' || process.platform === 'openbsd') {
    return ['-n', '-c', '1', '-W', String(ICMP_TIMEOUT_MS), address];
  }
  return ['-n', '-c', '1', '-W', '1', address];
}

function pingHost(address) {
  return new Promise((resolve) => {
    execFile(
      'ping',
      getPingArguments(address),
      { timeout: ICMP_TIMEOUT_MS + 400, windowsHide: true, maxBuffer: 64 * 1024 },
      (error, stdout = '', stderr = '') => {
        const output = `${stdout}\n${stderr}`;
        const replyLine = output.split(/\r?\n/).find((line) =>
          /(?:\d+\s+bytes?\s+from\b|reply from\b|ответ от\b)/i.test(line) &&
          /(?:\bttl\s*=|\bbytes\s*=|число байт)/i.test(line)
        );
        const match = replyLine?.match(/(?:time|время)\s*([=<])?\s*([\d.,]+)\s*(?:ms|мс)/i);
        if (replyLine) {
          const value = match ? Number.parseFloat(match[2].replace(',', '.')) : null;
          const isLessThan = match?.[1] === '<';
          resolve({
            reachable: true,
            ms: Number.isFinite(value) ? (isLessThan ? Math.min(value, 1) : value) : null,
            display: isLessThan && Number.isFinite(value) ? `<${value} ms` : null,
            error: null,
          });
          return;
        }
        if (error?.code === 'ENOENT') {
          resolve({ reachable: false, ms: null, display: null, error: 'Утилита ping не найдена' });
          return;
        }
        resolve({ reachable: false, ms: null, display: null, error: 'Нет ICMP-ответа' });
      }
    );
  });
}

function makeDnsQuery(domain) {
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
  question.writeUInt16BE(1, 0); // A record.
  question.writeUInt16BE(1, 2); // IN class.
  return { id, packet: Buffer.concat([header, questionName, question]) };
}

function queryDns(address, domain = DNS_TEST_NAME) {
  return new Promise((resolve) => {
    const family = net.isIP(address);
    if (!family) {
      resolve({ responded: false, ms: null, rcode: null, rcodeName: null, error: 'Не удалось определить адрес DNS-сервера.' });
      return;
    }

    let query;
    try {
      query = makeDnsQuery(domain);
    } catch (error) {
      resolve({ responded: false, ms: null, rcode: null, rcodeName: null, error: error.message });
      return;
    }

    const socket = dgram.createSocket(family === 6 ? 'udp6' : 'udp4');
    const startedAt = process.hrtime.bigint();
    let finished = false;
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
    const timer = setTimeout(() => {
      finish({ responded: false, ms: null, rcode: null, rcodeName: null, error: 'Таймаут DNS-запроса' });
    }, DNS_TIMEOUT_MS);

    socket.on('error', () => {
      finish({ responded: false, ms: null, rcode: null, rcodeName: null, error: 'Не удалось отправить DNS-запрос' });
    });
    socket.on('message', (message) => {
      if (message.length < 12 || message.readUInt16BE(0) !== query.id) return;
      const flags = message.readUInt16BE(2);
      if ((flags & 0x8000) === 0) return;
      const rcode = flags & 0x000f;
      const elapsed = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      finish({
        responded: true,
        ms: elapsed,
        rcode,
        rcodeName: RCODE_NAMES[rcode] || `RCODE ${rcode}`,
        error: rcode === 0 ? null : (RCODE_NAMES[rcode] || `RCODE ${rcode}`),
      });
    });

    try {
      socket.connect(53, address, () => {
        socket.send(query.packet, (error) => {
          if (error) {
            finish({ responded: false, ms: null, rcode: null, rcodeName: null, error: 'Не удалось отправить DNS-запрос' });
          }
        });
      });
    } catch {
      finish({ responded: false, ms: null, rcode: null, rcodeName: null, error: 'Не удалось подключиться к DNS-серверу' });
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

async function probeServer(entry) {
  const base = {
    name: entry.name,
    address: entry.address,
    ip: null,
    family: null,
    ping: { reachable: false, ms: null, display: null, error: null },
    dns: { responded: false, ms: null, rcode: null, rcodeName: null, error: null },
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
  const [ping, dnsResult] = await Promise.all([pingHost(ip), queryDns(ip)]);
  return { ...base, ip, family, ping, dns: dnsResult };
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

function getLocalAddresses() {
  const addresses = [];
  for (const [interfaceName, records] of Object.entries(os.networkInterfaces())) {
    for (const record of records || []) {
      const family = typeof record.family === 'number'
        ? (record.family === 4 ? 'IPv4' : 'IPv6')
        : record.family;
      if (!record.internal && (family === 'IPv4' || family === 'IPv6')) {
        addresses.push({ address: record.address, family, interface: interfaceName });
      }
    }
  }
  addresses.sort((a, b) => (a.family === 'IPv4' ? 0 : 1) - (b.family === 'IPv4' ? 0 : 1));
  return addresses;
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/info' && req.method === 'GET') {
    json(res, 200, {
      hostname: os.hostname(),
      localAddresses: getLocalAddresses(),
      platform: os.platform(),
    });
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
    const entries = body.servers.map(makeEntry);
    const startedAt = Date.now();
    const results = await mapLimit(entries, 8, probeServer);
    json(res, 200, { results, durationMs: Date.now() - startedAt, checkedAt: new Date().toISOString() });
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

  res.writeHead(200, {
    'Content-Type': asset.contentType,
    'Content-Length': asset.body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(asset.body);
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

  // The Windows release is self-contained and opens its local interface on launch.
  if (process.pkg && process.platform === 'win32' && process.env.DNS_PULSE_NO_BROWSER !== '1') {
    setTimeout(() => {
      execFile('cmd.exe', ['/d', '/s', '/c', `start "" "${url}"`], { windowsHide: true }, (error) => {
        if (error) console.warn('Не удалось автоматически открыть браузер. Откройте адрес:', url);
      });
    }, 700);
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && !HAS_EXPLICIT_PORT && !usedFallbackPort) {
    usedFallbackPort = true;
    console.warn(`Порт ${PORT} занят, выбираем свободный порт.`);
    server.listen(0, HOST);
    return;
  }
  console.error('Не удалось запустить сервер:', error.message);
  process.exitCode = 1;
});

server.listen(PORT, HOST);
