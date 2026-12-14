'use strict';

const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const { domainToASCII } = require('node:url');

const ROUTER_REQUEST_TIMEOUT_MS = 6000;
const ROUTER_LOOKUP_TIMEOUT_MS = 2500;
const ROUTER_RESPONSE_LIMIT_BYTES = 64 * 1024;
const ALLOWED_ROUTER_PORTS = new Set([80, 443, 49000, 49443]);
const WAN_COMMON_SERVICE = 'urn:dslforum-org:service:WANCommonInterfaceConfig:1';
const WAN_COMMON_PATH = '/upnp/control/WANCommonIFC1';
const GET_LINK_PROPERTIES_BODY = `<?xml version="1.0" encoding="utf-8"?>\n<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:GetCommonLinkProperties xmlns:u="${WAN_COMMON_SERVICE}"/></s:Body></s:Envelope>`;

function normalizeRouterHost(value) {
  if (typeof value !== 'string') throw new Error('INVALID_ROUTER_HOST');
  const host = value.trim().replace(/^\[|\]$/g, '');
  if (!host || host.length > 253 || /[\s/@?#\\]/.test(host) || host.includes('://')) throw new Error('INVALID_ROUTER_HOST');
  const ipFamily = net.isIP(host.split('%')[0]);
  if (ipFamily) {
    if (host.includes('%')) throw new Error('INVALID_ROUTER_HOST');
    if (!isPrivateRouterAddress(host)) throw new Error('ROUTER_HOST_MUST_BE_LOCAL');
    return host;
  }
  const ascii = domainToASCII(host.replace(/\.$/, '')).toLowerCase();
  if (!ascii || ascii.length > 253 || ascii.split('.').some((label) => !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) {
    throw new Error('INVALID_ROUTER_HOST');
  }
  return ascii;
}

function isPrivateRouterAddress(address) {
  const normalized = String(address || '').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const family = net.isIP(normalized);
  if (family === 4) {
    const [a, b] = normalized.split('.').map(Number);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (family === 6) {
    return /^f[cd]/i.test(normalized) || /^fe[89ab]/i.test(normalized)
      || /^::ffff:(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(normalized);
  }
  return false;
}

async function resolvePrivateRouterHost(host, lookup = dns.lookup, options = {}) {
  const family = net.isIP(host.split('%')[0]);
  if (family) {
    if (!isPrivateRouterAddress(host)) throw new Error('ROUTER_HOST_MUST_BE_LOCAL');
    return [{ address: host, family }];
  }
  let addresses;
  let timer;
  try {
    const lookupPromise = Promise.resolve().then(() => lookup(host, { all: true, verbatim: true }));
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('ROUTER_HOST_LOOKUP_FAILED')), options.lookupTimeoutMs || ROUTER_LOOKUP_TIMEOUT_MS);
    });
    addresses = await Promise.race([lookupPromise, timeoutPromise]);
  } catch {
    throw new Error('ROUTER_HOST_LOOKUP_FAILED');
  } finally {
    clearTimeout(timer);
  }
  if (!Array.isArray(addresses) || addresses.length === 0 || addresses.some((entry) => !isPrivateRouterAddress(entry?.address))) {
    throw new Error('ROUTER_HOST_MUST_BE_LOCAL');
  }
  return addresses.slice(0, 8).map((entry) => ({ address: entry.address, family: entry.family || net.isIP(entry.address) }));
}

function decodeXmlText(value) {
  return String(value || '').replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    const lower = code.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const numeric = lower.startsWith('#x') ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    return Number.isFinite(numeric) && numeric >= 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : '';
  }).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

function extractSoapValue(xml, tagName) {
  if (typeof xml !== 'string' || xml.length > ROUTER_RESPONSE_LIMIT_BYTES || /<!DOCTYPE|<!ENTITY/i.test(xml)) return null;
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const expression = new RegExp(`<(?:(?:[A-Za-z0-9_-]+):)?${escaped}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[A-Za-z0-9_-]+):)?${escaped}\\s*>`, 'i');
  const match = xml.match(expression);
  return match ? decodeXmlText(match[1]) : null;
}

function parseRouterWanResponse(xml) {
  if (typeof xml !== 'string' || xml.length > ROUTER_RESPONSE_LIMIT_BYTES) throw new Error('INVALID_ROUTER_RESPONSE');
  const fault = extractSoapValue(xml, 'faultstring') || extractSoapValue(xml, 'errorDescription');
  if (fault || /<(?:(?:[\w-]+):)?Fault\b/i.test(xml)) throw new Error('ROUTER_API_FAULT');
  const wanAccessType = extractSoapValue(xml, 'NewWANAccessType');
  const accessProvider = extractSoapValue(xml, 'NewWANAccessProvider');
  const maxBitRateDown = normalizeBitRate(extractSoapValue(xml, 'NewLayer1DownstreamMaxBitRate'));
  const maxBitRateUp = normalizeBitRate(extractSoapValue(xml, 'NewLayer1UpstreamMaxBitRate'));
  if (!wanAccessType && !accessProvider && maxBitRateDown === null && maxBitRateUp === null) throw new Error('ROUTER_API_UNSUPPORTED');
  return {
    wanAccessType: wanAccessType ? wanAccessType.slice(0, 80) : null,
    accessProvider: accessProvider ? accessProvider.slice(0, 120) : null,
    maxBitRateDown,
    maxBitRateUp,
    source: 'TR-064 WANCommonInterfaceConfig',
    confidence: 'device-reported',
  };
}

function normalizeBitRate(value) {
  if (!value || !/^\d{1,12}$/.test(value)) return null;
  const bitsPerSecond = Number(value);
  return Number.isSafeInteger(bitsPerSecond) && bitsPerSecond >= 0 ? bitsPerSecond : null;
}

function performSoapRequest({ host, address, family, protocol, port, username, password, requestImpl, timeoutMs }) {
  const client = requestImpl || (protocol === 'https' ? https.request : http.request);
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
    const options = {
      protocol: `${protocol}:`,
      hostname: address,
      family,
      port,
      method: 'POST',
      path: WAN_COMMON_PATH,
      servername: protocol === 'https' && net.isIP(host) === 0 ? host : undefined,
      headers: {
        Host: `${net.isIP(host) === 6 ? `[${host}]` : host}${port === (protocol === 'https' ? 443 : 80) ? '' : `:${port}`}`,
        Authorization: `Basic ${auth}`,
        'Content-Type': 'text/xml; charset="utf-8"',
        SOAPAction: `"${WAN_COMMON_SERVICE}#GetCommonLinkProperties"`,
        'Content-Length': Buffer.byteLength(GET_LINK_PROPERTIES_BODY),
        Accept: 'text/xml',
        Connection: 'close',
      },
      timeout: timeoutMs,
      maxHeaderSize: 8192,
      rejectUnauthorized: true,
    };
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(result);
    };
    let request;
    try {
      request = client(options, (response) => {
        const chunks = [];
        let totalBytes = 0;
        response.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > ROUTER_RESPONSE_LIMIT_BYTES) {
            response.destroy(new Error('ROUTER_RESPONSE_TOO_LARGE'));
            return;
          }
          chunks.push(Buffer.from(chunk));
        });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            finish(new Error(response.statusCode >= 300 && response.statusCode < 400 ? 'ROUTER_REDIRECT_BLOCKED' : 'ROUTER_HTTP_ERROR'));
            return;
          }
          finish(null, Buffer.concat(chunks).toString('utf8'));
        });
        response.on('error', () => finish(new Error('ROUTER_REQUEST_FAILED')));
      });
    } catch {
      finish(new Error('ROUTER_REQUEST_FAILED'));
      return;
    }
    request.setTimeout?.(timeoutMs, () => {
      request.destroy?.(new Error('ROUTER_REQUEST_TIMEOUT'));
      finish(new Error('ROUTER_REQUEST_TIMEOUT'));
    });
    request.on?.('error', (error) => finish(new Error(error?.message === 'ROUTER_RESPONSE_TOO_LARGE' ? error.message : (error?.code === 'ETIMEDOUT' ? 'ROUTER_REQUEST_TIMEOUT' : 'ROUTER_REQUEST_FAILED'))));
    request.end(GET_LINK_PROPERTIES_BODY);
  });
}

async function queryRouterWanProfile(input, dependencies = {}) {
  const host = normalizeRouterHost(input?.host);
  const protocol = input?.protocol === 'https' ? 'https' : (input?.protocol === 'http' || input?.protocol == null ? 'http' : null);
  if (!protocol) throw new Error('INVALID_ROUTER_PROTOCOL');
  const port = Number(input?.port ?? (protocol === 'https' ? 49443 : 49000));
  if (!Number.isInteger(port) || !ALLOWED_ROUTER_PORTS.has(port)) throw new Error('INVALID_ROUTER_PORT');
  const username = typeof input?.username === 'string' ? input.username.trim() : '';
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!username || username.length > 128 || !password || password.length > 256 || /[\r\n\u0000]/.test(username + password)) {
    throw new Error('ROUTER_AUTH_REQUIRED');
  }
  const addresses = await resolvePrivateRouterHost(host, dependencies.lookup || dns.lookup, { lookupTimeoutMs: dependencies.lookupTimeoutMs });
  const requestImpl = dependencies.requestImpl || (protocol === 'https' ? https.request : http.request);
  let lastError = null;
  for (const candidate of addresses) {
    try {
      const xml = await performSoapRequest({
        host,
        address: candidate.address,
        family: candidate.family,
        protocol,
        port,
        username,
        password,
        requestImpl,
        timeoutMs: dependencies.timeoutMs || ROUTER_REQUEST_TIMEOUT_MS,
      });
      return { checkedAt: new Date().toISOString(), ...parseRouterWanResponse(xml) };
    } catch (error) {
      lastError = error;
      if (error.message === 'ROUTER_API_UNSUPPORTED' || error.message === 'ROUTER_API_FAULT') break;
    }
  }
  throw new Error(lastError?.message || 'ROUTER_REQUEST_FAILED');
}

function getRouterErrorMessage(errorCode) {
  const messages = {
    INVALID_ROUTER_HOST: 'Укажите локальный адрес роутера без схемы и пути.',
    ROUTER_HOST_MUST_BE_LOCAL: 'Роутер должен разрешаться только в локальный или приватный IP-адрес.',
    ROUTER_HOST_LOOKUP_FAILED: 'Не удалось разрешить локальное имя роутера.',
    INVALID_ROUTER_PROTOCOL: 'Поддерживаются только HTTP и HTTPS.',
    INVALID_ROUTER_PORT: 'Для TR-064 поддерживаются порты 80, 443, 49000 и 49443.',
    ROUTER_AUTH_REQUIRED: 'Для чтения сведений введите имя пользователя и пароль роутера.',
    ROUTER_API_UNSUPPORTED: 'Роутер не сообщил параметры WAN через совместимый TR-064 API.',
    ROUTER_API_FAULT: 'Роутер отклонил TR-064 запрос. Проверьте доступ и учётные данные.',
    ROUTER_HTTP_ERROR: 'TR-064 API вернул ошибку HTTP.',
    ROUTER_REDIRECT_BLOCKED: 'Перенаправление роутера заблокировано из соображений безопасности.',
    ROUTER_REQUEST_TIMEOUT: 'Роутер не ответил вовремя.',
    ROUTER_RESPONSE_TOO_LARGE: 'Ответ роутера превышает допустимый размер.',
    INVALID_ROUTER_RESPONSE: 'Ответ роутера не распознан.',
    ROUTER_REQUEST_FAILED: 'Не удалось выполнить локальный запрос к TR-064 API.',
  };
  return messages[errorCode] || 'Не удалось прочитать профиль роутера.';
}

module.exports = {
  ALLOWED_ROUTER_PORTS,
  ROUTER_RESPONSE_LIMIT_BYTES,
  extractSoapValue,
  getRouterErrorMessage,
  isPrivateRouterAddress,
  normalizeRouterHost,
  parseRouterWanResponse,
  queryRouterWanProfile,
  resolvePrivateRouterHost,
};
