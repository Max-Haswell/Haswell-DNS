'use strict';

const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const dns = require('node:dns').promises;
const net = require('node:net');
const tls = require('node:tls');
const { Agent, fetch: undiciFetch } = require('undici');
const { confidenceInterval95, median, quantile } = require('./statistics');
// Curated from LibreSpeed's public server list; each endpoint is health-checked at runtime.
const DEFAULT_SPEED_TEST_SERVERS = require('./speed-test-servers.json');

const SPEED_TEST_HOST = 'https://speed.cloudflare.com';
const EARTH_RADIUS_KM = 6371.0088;
const LATENCY_SAMPLE_COUNT = 3;
const SERVER_PING_SAMPLE_COUNT = 3;
const SERVER_SELECTION_CONCURRENCY = 8;
const SERVER_PING_TIMEOUT_MS = 2_000;
const CALIBRATION_BYTES = 1_000_000;
const DOWNLOAD_STREAMS = 4;
const UPLOAD_STREAMS = 4;
const DOWNLOAD_TARGET_MS = 4_500;
const UPLOAD_TARGET_MS = 4_500;
const UPLOAD_CHUNK_BYTES = 256 * 1024;
const PROGRESS_INTERVAL_MS = 200;
const PROGRESS_WINDOW_MS = 1_000;
const MIN_DOWNLOAD_BYTES = 1_000_000;
const MAX_DOWNLOAD_BYTES = 200_000_000;
const MIN_UPLOAD_BYTES = 1_000_000;
const MAX_UPLOAD_BYTES = 160_000_000;
const LIBRESPEED_CHUNK_BYTES = 1_048_576;
const AUTOMATIC_SERVER_CANDIDATE_LIMIT = 3;
const AUTOMATIC_LATENCY_LEADER_COUNT = 2;
const SELECTION_CALIBRATION_DOWNLOAD_BYTES = LIBRESPEED_CHUNK_BYTES;
const SELECTION_CALIBRATION_UPLOAD_BYTES = 500_000;
const SELECTION_CALIBRATION_TIMEOUT_MS = 8_000;
const AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES = AUTOMATIC_SERVER_CANDIDATE_LIMIT
  * (SELECTION_CALIBRATION_DOWNLOAD_BYTES + SELECTION_CALIBRATION_UPLOAD_BYTES);
const CALIBRATION_TIMEOUT_MS = 12_000;
const TRANSFER_TIMEOUT_MS = 25_000;
const LATENCY_TIMEOUT_MS = 6_000;
const FAMILY_AGENTS = new Map();
const ALLOWED_SPEED_TEST_STREAM_COUNTS = [1, 4, 8];
const ALLOWED_SPEED_TEST_DATA_LIMITS_MB = [25, 100, 360];
const SPEED_TEST_MODES = Object.freeze(['quick', 'standard', 'accurate']);
const SPEED_TEST_MODE_CONFIG = Object.freeze({
  quick: { calibrationBytes: 250_000, targetMs: 2_500, latencySamples: 2, candidateLimit: 1 },
  standard: { calibrationBytes: CALIBRATION_BYTES, targetMs: 4_500, latencySamples: LATENCY_SAMPLE_COUNT, candidateLimit: AUTOMATIC_SERVER_CANDIDATE_LIMIT },
  accurate: { calibrationBytes: 2_000_000, targetMs: 8_000, latencySamples: 7, candidateLimit: AUTOMATIC_SERVER_CANDIDATE_LIMIT },
});
const MIN_SPEED_TEST_BUDGET_BYTES = 5_000_000;

function normalizeSpeedTestMode(value) {
  const mode = value === null || value === undefined || value === '' ? 'standard' : String(value).toLowerCase();
  if (!SPEED_TEST_MODES.includes(mode)) throw new Error('INVALID_SPEED_TEST_MODE');
  return mode;
}

function normalizeSpeedTestBudgetBytes(value, maxDataMb = 360) {
  const maximum = normalizeSpeedTestDataLimitMb(maxDataMb) * 1_000_000;
  if (value === null || value === undefined || value === '') return maximum;
  const bytes = Number(value);
  if (!Number.isSafeInteger(bytes) || bytes < MIN_SPEED_TEST_BUDGET_BYTES || bytes > maximum) {
    throw new Error('INVALID_SPEED_TEST_BUDGET');
  }
  return bytes;
}

function normalizeSpeedTestIpFamily(value) {
  if (value === null || value === undefined || value === '' || value === 'auto' || value === 'any') return 'auto';
  if (value === 4 || value === '4' || String(value).toLowerCase() === 'ipv4') return 4;
  if (value === 6 || value === '6' || String(value).toLowerCase() === 'ipv6') return 6;
  throw new Error('INVALID_SPEED_TEST_IP_FAMILY');
}

function normalizeSpeedTestStreamCount(value) {
  if (value === null || value === undefined || value === '') return DOWNLOAD_STREAMS;
  const count = Number(value);
  if (!ALLOWED_SPEED_TEST_STREAM_COUNTS.includes(count)) throw new Error('INVALID_SPEED_TEST_STREAM_COUNT');
  return count;
}

function normalizeSpeedTestDataLimitMb(value) {
  if (value === null || value === undefined || value === '') return 360;
  const limit = Number(value);
  if (!ALLOWED_SPEED_TEST_DATA_LIMITS_MB.includes(limit)) throw new Error('INVALID_SPEED_TEST_DATA_LIMIT');
  return limit;
}

function getSpeedTestFetch(ipFamily = 'auto', sourceAddress = null) {
  const family = normalizeSpeedTestIpFamily(ipFamily);
  const addressFamily = sourceAddress ? net.isIP(String(sourceAddress).split('%')[0]) : 0;
  if (sourceAddress && !addressFamily) throw new Error('INVALID_SPEED_TEST_SOURCE_ADDRESS');
  const effectiveFamily = family === 'auto' ? addressFamily : family;
  if (addressFamily && effectiveFamily && addressFamily !== effectiveFamily) throw new Error('SPEED_TEST_SOURCE_FAMILY_MISMATCH');
  if (effectiveFamily === 'auto' && !sourceAddress) return fetch;
  const key = `${effectiveFamily || 'auto'}:${sourceAddress || ''}`;
  if (!FAMILY_AGENTS.has(key)) {
    const connect = { autoSelectFamily: effectiveFamily === 'auto' };
    if (effectiveFamily !== 'auto') connect.family = effectiveFamily;
    if (sourceAddress) connect.localAddress = sourceAddress;
    FAMILY_AGENTS.set(key, new Agent({ connect }));
  }
  const dispatcher = FAMILY_AGENTS.get(key);
  return (url, options = {}) => undiciFetch(url, { ...options, dispatcher });
}

function defaultNowNs() {
  return process.hrtime.bigint();
}

async function measureConnectionTimings(host, options = {}) {
  const nowNs = options.nowNs || defaultNowNs;
  const family = normalizeSpeedTestIpFamily(options.ipFamily);
  const sourceAddress = options.sourceAddress || null;
  const sourceFamily = sourceAddress ? net.isIP(String(sourceAddress).split('%')[0]) : 0;
  if (sourceAddress && !sourceFamily) throw new Error('INVALID_SPEED_TEST_SOURCE_ADDRESS');
  if (family !== 'auto' && sourceFamily && family !== sourceFamily) throw new Error('SPEED_TEST_SOURCE_FAMILY_MISMATCH');
  const targetFamily = family === 'auto' ? sourceFamily : family;
  const literalFamily = net.isIP(String(host || '').split('%')[0]);
  let dnsLookupMs = null;
  let address = literalFamily ? host : null;
  let dnsError = null;
  if (!literalFamily) {
    const lookupStartedAt = nowNs();
    try {
      const lookupImpl = options.lookupImpl || dns.lookup;
      const records = await lookupImpl(host, { all: true, verbatim: true, ...(targetFamily ? { family: targetFamily } : {}) });
      address = records.find((record) => !targetFamily || record.family === targetFamily)?.address || records[0]?.address || null;
      dnsLookupMs = Math.max(0, Number(nowNs() - lookupStartedAt) / 1_000_000);
      if (!address) dnsError = 'NO_ADDRESS';
    } catch (error) {
      dnsLookupMs = Math.max(0, Number(nowNs() - lookupStartedAt) / 1_000_000);
      dnsError = error?.code || 'DNS_LOOKUP_FAILED';
    }
  }
  const actualFamily = net.isIP(String(address || '').split('%')[0]);
  if (!address || (sourceFamily && actualFamily !== sourceFamily)) {
    return { dnsLookupMs, tcpConnectMs: null, tlsHandshakeMs: null, errorCode: dnsError || 'NO_ADDRESS', error: dnsError || 'No matching address.' };
  }
  const port = Number.isInteger(options.port) ? options.port : 443;
  const secure = options.secure !== false;
  const startedAt = nowNs();
  let tcpConnectMs = null;
  let tlsHandshakeMs = secure ? null : null;
  let finished = false;
  let socket;
  return new Promise((resolve) => {
    const finish = (errorCode = null, error = null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve({
        dnsLookupMs,
        tcpConnectMs,
        tlsHandshakeMs,
        errorCode,
        error,
      });
    };
    const timer = setTimeout(() => finish('TIMEOUT', 'Connection timing probe timed out.'), options.timeoutMs || 3500);
    timer.unref?.();
    try {
      if (secure) {
        const connectTls = options.tlsConnectImpl || tls.connect;
        socket = connectTls({
          host: address,
          port,
          family: actualFamily,
          ...(sourceAddress ? { localAddress: sourceAddress } : {}),
          ...(literalFamily ? {} : { servername: host }),
          rejectUnauthorized: true,
        });
        socket.once('connect', () => {
          tcpConnectMs = Math.max(0, Number(nowNs() - startedAt) / 1_000_000);
        });
        socket.once('secureConnect', () => {
          const secureAt = nowNs();
          if (tcpConnectMs === null) tcpConnectMs = Math.max(0, Number(secureAt - startedAt) / 1_000_000);
          tlsHandshakeMs = Math.max(0, Number(secureAt - startedAt) / 1_000_000 - tcpConnectMs);
          finish();
        });
      } else {
        const connectTcp = options.tcpConnectImpl || net.createConnection;
        socket = connectTcp({ host: address, port, family: actualFamily, ...(sourceAddress ? { localAddress: sourceAddress } : {}) });
        socket.once('connect', () => {
          tcpConnectMs = Math.max(0, Number(nowNs() - startedAt) / 1_000_000);
          finish();
        });
      }
      socket.once('error', (error) => finish(error.code || 'CONNECTION_FAILED', error.message || 'Connection failed.'));
    } catch (error) {
      finish(error.code || 'CONNECTION_FAILED', error.message || 'Connection failed.');
    }
  });
}

function summarizeSpeedSamples(samples) {
  const rates = (Array.isArray(samples) ? samples : [])
    .map((sample) => typeof sample === 'number' ? sample : sample?.mbps)
    .filter((value) => Number.isFinite(value) && value >= 0);
  if (!rates.length) return { p10Mbps: null, p50Mbps: null, p90Mbps: null, dropCount: 0, dropPercent: null };
  const p10Mbps = quantile(rates, 0.1);
  const p50Mbps = quantile(rates, 0.5);
  const p90Mbps = quantile(rates, 0.9);
  const dropCount = p50Mbps > 0 ? rates.filter((rate) => rate < p50Mbps * 0.5).length : 0;
  const meanConfidenceInterval95 = confidenceInterval95(rates);
  return {
    p10Mbps,
    p50Mbps,
    p90Mbps,
    dropCount,
    dropPercent: (dropCount / rates.length) * 100,
    meanConfidenceInterval95,
  };
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function makeCacheToken(makeRandomBytes = randomBytes) {
  return `${Date.now()}-${makeRandomBytes(5).toString('hex')}`;
}

function commonHeaders() {
  return { 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity' };
}

async function readResponseBody(response, onBytes) {
  const readerStream = response.body;
  if (readerStream && typeof readerStream.getReader === 'function') {
    const reader = readerStream.getReader();
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunkBytes = Number(value?.byteLength ?? value?.length ?? 0);
        if (chunkBytes > 0) {
          bytes += chunkBytes;
          onBytes?.(chunkBytes);
        }
      }
    } finally {
      try { reader.releaseLock(); } catch { /* The stream may already be canceled. */ }
    }
    return bytes;
  }
  if (readerStream && typeof readerStream[Symbol.asyncIterator] === 'function') {
    let bytes = 0;
    for await (const chunk of readerStream) {
      const chunkBytes = Number(chunk?.byteLength ?? chunk?.length ?? 0);
      if (chunkBytes > 0) {
        bytes += chunkBytes;
        onBytes?.(chunkBytes);
      }
    }
    return bytes;
  }
  const responseBody = await response.arrayBuffer();
  const bytes = Number(responseBody?.byteLength ?? 0);
  if (bytes > 0) onBytes?.(bytes);
  return bytes;
}

function createStreamingUploadBody(totalBytes, makeRandomBytes, onBytes) {
  const remainingBytes = Math.max(0, Math.floor(totalBytes));
  return Readable.from((async function* streamRandomUpload() {
    let remaining = remainingBytes;
    while (remaining > 0) {
      const chunkSize = Math.min(UPLOAD_CHUNK_BYTES, remaining);
      const chunk = makeRandomBytes(chunkSize);
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (bytes.length !== chunkSize) throw new Error('INVALID_UPLOAD_CHUNK');
      onBytes?.(bytes.length);
      remaining -= bytes.length;
      yield bytes;
    }
  })());
}

async function measureHttpTransfer(url, init = {}, timeoutMs = TRANSFER_TIMEOUT_MS, dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const controller = new AbortController();
  const startedAt = nowNs();
  const isUpload = String(init.method || 'GET').toUpperCase() === 'POST';
  const expectedRequestBytes = Number.isFinite(dependencies.expectedRequestBytes)
    ? dependencies.expectedRequestBytes
    : (Buffer.isBuffer(init.body) ? init.body.length : 0);
  let responseBytes = 0;
  let ttfbMs = null;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  if (isUpload && Buffer.isBuffer(init.body)) dependencies.onTrafficBytes?.(init.body.length);
  try {
    const response = await fetchImpl(url, { ...init, cache: 'no-store', signal: controller.signal });
    const responseAt = nowNs();
    ttfbMs = Math.max(0, Number(responseAt - startedAt) / 1_000_000);
    if (!response.ok) {
      return { ok: false, ms: null, ttfbMs, bytes: isUpload ? expectedRequestBytes : 0, responseBytes: 0, mbps: null, error: `HTTP_${response.status}` };
    }
    responseBytes = await readResponseBody(response, (bytes) => {
      responseBytes += bytes;
      if (dependencies.onResponseBytes) dependencies.onResponseBytes(bytes);
      else dependencies.onTrafficBytes?.(bytes);
    });
    const bytes = isUpload ? expectedRequestBytes : responseBytes;
    const ms = Math.max(0, Number(nowNs() - startedAt) / 1_000_000);
    const ok = isUpload ? bytes > 0 : responseBytes > 0;
    return {
      ok,
      ms,
      ttfbMs,
      bytes,
      responseBytes,
      mbps: ok && bytes > 0 && ms > 0 ? (bytes * 8) / ms / 1000 : null,
      error: ok ? null : 'EMPTY_RESPONSE',
    };
  } catch (error) {
    return {
      ok: false,
      ms: null,
      ttfbMs,
      bytes: isUpload ? expectedRequestBytes : responseBytes,
      responseBytes,
      mbps: null,
      error: error.name === 'AbortError' ? 'TIMEOUT' : (error.cause?.code || error.code || 'NETWORK_ERROR'),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function measureHttpBatch(requests, timeoutMs = TRANSFER_TIMEOUT_MS, dependencies = {}) {
  const nowNs = dependencies.nowNs || defaultNowNs;
  const onProgress = typeof dependencies.onProgress === 'function' ? dependencies.onProgress : null;
  const startedAt = nowNs();
  const direction = dependencies.direction || (requests.some(({ init }) => String(init?.method || 'GET').toUpperCase() === 'POST') ? 'upload' : 'download');
  const windowNs = BigInt(PROGRESS_WINDOW_MS) * 1_000_000n;
  const events = [{ at: startedAt, bytes: 0 }];
  let transferredBytes = 0;
  let completedStreams = 0;
  let finishedStreams = 0;
  let lastPublishedAt = startedAt;

  const publishProgress = (force = false) => {
    if (!onProgress) return;
    const at = nowNs();
    if (!force && at - lastPublishedAt < 150_000_000n) return;
    while (events.length > 1 && at - events[1].at >= windowNs) events.shift();
    const first = events[0];
    const elapsedMs = Math.max(0, Number(at - startedAt) / 1_000_000);
    const windowMs = Math.max(0, Number(at - first.at) / 1_000_000);
    const averageMbps = elapsedMs > 0 ? (transferredBytes * 8) / (elapsedMs * 1000) : 0;
    const currentMbps = windowMs > 0 ? ((transferredBytes - first.bytes) * 8) / (windowMs * 1000) : 0;
    try {
      onProgress({
        direction,
        elapsedMs,
        bytes: transferredBytes,
        currentMbps: Number.isFinite(currentMbps) ? currentMbps : 0,
        averageMbps: Number.isFinite(averageMbps) ? averageMbps : 0,
        completedStreams,
        finishedStreams,
        streams: requests.length,
      });
    } catch { /* A disconnected progress consumer must not fail the measurement. */ }
    lastPublishedAt = at;
  };
  const reportBytes = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    transferredBytes += bytes;
    dependencies.onTrafficBytes?.(bytes);
    events.push({ at: nowNs(), bytes: transferredBytes });
    publishProgress();
  };

  let progressTimer = null;
  if (onProgress) {
    publishProgress(true);
    progressTimer = setInterval(() => publishProgress(true), PROGRESS_INTERVAL_MS);
    progressTimer.unref?.();
  }

  let results;
  try {
    results = await Promise.all(requests.map(async (request) => {
      const { url, init = {}, bodyFactory, bodyBytes } = request;
      const isUpload = String(init.method || 'GET').toUpperCase() === 'POST';
      const requestInit = { ...init };
      if (typeof bodyFactory === 'function') {
        requestInit.body = bodyFactory(reportBytes);
        requestInit.duplex = 'half';
        if (Number.isFinite(bodyBytes)) {
          requestInit.headers = { ...(requestInit.headers || {}), 'Content-Length': String(bodyBytes) };
        }
      }
      const result = await measureHttpTransfer(url, requestInit, timeoutMs, {
        ...dependencies,
        onProgress: undefined,
        onResponseBytes: !isUpload ? reportBytes : undefined,
        expectedRequestBytes: Number.isFinite(bodyBytes) ? bodyBytes : undefined,
      });
      finishedStreams += 1;
      if (result.ok) completedStreams += 1;
      publishProgress(true);
      return result;
    }));
  } finally {
    if (progressTimer) clearInterval(progressTimer);
  }

  const elapsedMs = Number(nowNs() - startedAt) / 1_000_000;
  const successful = results.filter((result) => result.ok);
  const bytes = successful.reduce((total, result) => total + result.bytes, 0);
  const responseBytes = successful.reduce((total, result) => total + result.responseBytes, 0);
  const ok = successful.length > 0;
  const mbps = ok && bytes > 0 && elapsedMs > 0 ? (bytes * 8) / elapsedMs / 1000 : null;
  const timeSamples = [];
  let windowStart = 0;
  let lastTimeSample = -Infinity;
  for (let index = 1; index < events.length; index += 1) {
    const event = events[index];
    while (windowStart < index - 1 && event.at - events[windowStart + 1].at > windowNs) windowStart += 1;
    const baseline = events[windowStart];
    const elapsedWindowMs = Math.max(0, Number(event.at - baseline.at) / 1_000_000);
    const elapsedFromStartMs = Math.max(0, Number(event.at - startedAt) / 1_000_000);
    if (elapsedWindowMs <= 0 || elapsedFromStartMs - lastTimeSample < 100) continue;
    const rate = ((event.bytes - baseline.bytes) * 8) / (elapsedWindowMs * 1000);
    if (!Number.isFinite(rate) || rate < 0) continue;
    timeSamples.push({ elapsedMs: elapsedFromStartMs, mbps: rate, bytes: event.bytes, timestamp: new Date().toISOString() });
    lastTimeSample = elapsedFromStartMs;
  }
  if (timeSamples.length > 1800) timeSamples.splice(0, timeSamples.length - 1800);
  const percentiles = summarizeSpeedSamples(timeSamples);
  if (onProgress) {
    try {
      onProgress({
        direction,
        elapsedMs,
        bytes: transferredBytes,
        currentMbps: Number.isFinite(mbps) ? mbps : 0,
        averageMbps: Number.isFinite(mbps) ? mbps : 0,
        completedStreams,
        finishedStreams,
        streams: requests.length,
        final: true,
      });
    } catch { /* The final result is authoritative even when progress cannot be delivered. */ }
  }
  return {
    ok,
    ms: elapsedMs,
    bytes,
    responseBytes,
    mbps,
    timeSamples,
    percentiles,
    streams: requests.length,
    completedStreams: successful.length,
    results,
    error: !ok ? (results.find((result) => result.error)?.error || 'NETWORK_ERROR') : (successful.length === requests.length ? null : 'PARTIAL_TRANSFER'),
  };
}

function estimateTransferMbps(sample, baselineLatencyMs) {
  if (!sample?.ok || !Number.isFinite(sample.ms) || sample.ms <= 0 || sample.bytes <= 0) return null;
  const measuredTransferMs = Number.isFinite(baselineLatencyMs)
    ? sample.ms - Math.max(0, baselineLatencyMs)
    : sample.ms;
  // Very short samples are dominated by response overhead and timing jitter.
  // Use their full duration rather than dividing by a near-zero remainder.
  const transferMs = measuredTransferMs > Math.max(1, sample.ms * 0.12) ? measuredTransferMs : sample.ms;
  const mbps = (sample.bytes * 8) / transferMs / 1000;
  return Number.isFinite(mbps) && mbps > 0 ? mbps : null;
}

function chooseTransferSize(mbps, streamCount, targetMs, minimumBytes, maximumBytes) {
  const estimatedBytes = Number.isFinite(mbps) && mbps > 0
    ? (mbps * 1_000_000 * targetMs) / 8_000
    : minimumBytes;
  const totalBytes = Math.round(clamp(estimatedBytes, minimumBytes, maximumBytes));
  const bytesPerStream = Math.max(1, Math.ceil(totalBytes / streamCount));
  return { bytesPerStream, totalBytes: bytesPerStream * streamCount };
}

function planSpeedTestDataBudget(maxDataMb = 360, streamCount = DOWNLOAD_STREAMS, additionalCalibrationBytes = 0, options = {}) {
  const normalizedLimit = normalizeSpeedTestDataLimitMb(maxDataMb);
  const normalizedStreams = normalizeSpeedTestStreamCount(streamCount);
  const dataLimitBytes = Number.isSafeInteger(options.dataLimitBytes)
    ? Math.min(normalizedLimit * 1_000_000, options.dataLimitBytes)
    : normalizedLimit * 1_000_000;
  const calibrationBytes = Number.isSafeInteger(options.calibrationBytes) && options.calibrationBytes > 0
    ? options.calibrationBytes
    : CALIBRATION_BYTES;
  const selectionReserveBytes = Number.isFinite(Number(additionalCalibrationBytes))
    ? Math.max(0, Math.floor(Number(additionalCalibrationBytes)))
    : 0;
  const latencyReserveBytes = Number.isSafeInteger(options.latencyReserveBytes)
    ? Math.max(0, options.latencyReserveBytes)
    : 0;
  const calibrationResponseReserveBytes = Number.isSafeInteger(options.calibrationResponseReserveBytes)
    ? Math.max(0, options.calibrationResponseReserveBytes)
    : 0;
  const downloadCalibrationBytes = Math.ceil(calibrationBytes / LIBRESPEED_CHUNK_BYTES) * LIBRESPEED_CHUNK_BYTES;
  const calibrationReserveBytes = downloadCalibrationBytes + calibrationBytes + selectionReserveBytes
    + latencyReserveBytes + calibrationResponseReserveBytes;
  const transferBudgetBytes = Math.max(0, dataLimitBytes - calibrationReserveBytes);
  const rawDownloadBudget = Math.min(MAX_DOWNLOAD_BYTES, Math.floor(transferBudgetBytes * 0.6));
  const rawUploadBudget = Math.min(MAX_UPLOAD_BYTES, transferBudgetBytes - rawDownloadBudget);
  const downloadBudget = Math.floor(rawDownloadBudget / normalizedStreams) * normalizedStreams;
  const uploadBudget = Math.floor(rawUploadBudget / normalizedStreams) * normalizedStreams;
  return {
    maxDataMb: normalizedLimit,
    dataLimitBytes,
    calibrationBytes,
    downloadCalibrationBytes,
    calibrationReserveBytes,
    selectionReserveBytes,
    latencyReserveBytes,
    calibrationResponseReserveBytes,
    transferBudgetBytes,
    downloadBudget,
    uploadBudget,
  };
}

function planChunkedDownload(totalBytes, maximumStreams = DOWNLOAD_STREAMS, chunkBytes = LIBRESPEED_CHUNK_BYTES) {
  const boundedBytes = Math.max(chunkBytes, Math.floor(totalBytes));
  const streams = Math.max(1, Math.min(maximumStreams, Math.floor(boundedBytes / chunkBytes)));
  const bytesPerStream = Math.max(chunkBytes, Math.floor((boundedBytes / streams) / chunkBytes) * chunkBytes);
  return { bytesPerStream, totalBytes: bytesPerStream * streams, streams };
}

function getBatchTimeoutMs(totalBytes, mbps, latencyMs) {
  if (!Number.isFinite(mbps) || mbps <= 0) return TRANSFER_TIMEOUT_MS;
  const expectedMs = (totalBytes * 8) / mbps / 1000;
  const allowance = expectedMs * 2 + (Number.isFinite(latencyMs) ? Math.max(0, latencyMs) * 2 : 0) + 5_000;
  return Math.round(clamp(allowance, TRANSFER_TIMEOUT_MS, 45_000));
}

function normalizeServerBase(server) {
  if (!server || typeof server.server !== 'string') throw new Error('INVALID_SERVER_URL');
  const raw = server.server.trim();
  const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('INSECURE_SERVER_URL');
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

function buildServerUrl(server, endpoint, query = {}) {
  if (typeof endpoint !== 'string' || !endpoint.trim() || /^[a-z][a-z0-9+.-]*:/i.test(endpoint) || endpoint.startsWith('//')) {
    throw new Error('INVALID_SERVER_ENDPOINT');
  }
  const base = normalizeServerBase(server);
  const url = new URL(endpoint.replace(/^\/+/, ''), base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new Error('INVALID_SERVER_ENDPOINT');
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
  return url.toString();
}

function validateSpeedTestServer(server) {
  if (!server || typeof server !== 'object' || typeof server.name !== 'string' || !server.name.trim()) {
    throw new Error('INVALID_SERVER_DEFINITION');
  }
  for (const key of ['dlURL', 'ulURL', 'pingURL', 'getIpURL']) {
    if (typeof server[key] !== 'string' || !server[key].trim()) throw new Error(`MISSING_SERVER_ENDPOINT_${key}`);
    buildServerUrl(server, server[key]);
  }
  return server;
}

function normalizeCustomSpeedTestServer(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.length > 512) throw new Error('INVALID_CUSTOM_SPEED_TEST_SERVER');
  let url;
  try { url = new URL(raw); } catch { throw new Error('INVALID_CUSTOM_SPEED_TEST_SERVER'); }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) {
    throw new Error('CUSTOM_SPEED_TEST_SERVER_REQUIRES_HTTPS');
  }
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  const server = {
    id: 'custom-user-server',
    name: `Custom · ${url.host}`,
    sponsorName: 'User-supplied test server',
    server: url.toString(),
    dlURL: 'backend/garbage.php',
    ulURL: 'backend/empty.php',
    pingURL: 'backend/empty.php',
    getIpURL: 'backend/getIP.php',
  };
  validateSpeedTestServer(server);
  return server;
}

async function measureHttpPing(url, dependencies = {}, timeoutMs = SERVER_PING_TIMEOUT_MS) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const controller = new AbortController();
  const startedAt = nowNs();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: commonHeaders(),
      cache: 'no-store',
      signal: controller.signal,
    });
    const responseAt = nowNs();
    const ttfbMs = Math.max(0, Number(responseAt - startedAt) / 1_000_000);
    const body = await response.arrayBuffer();
    const totalMs = Math.max(0, Number(nowNs() - startedAt) / 1_000_000);
    const bytes = Number(body?.byteLength ?? 0);
    try { dependencies.onTrafficBytes?.(bytes); } catch { /* Optional traffic accounting. */ }
    return {
      ok: response.ok,
      ms: response.ok ? ttfbMs : null,
      ttfbMs: response.ok ? ttfbMs : null,
      totalMs,
      bytes,
      error: response.ok ? null : `HTTP_${response.status}`,
    };
  } catch (error) {
    return { ok: false, ms: null, ttfbMs: null, totalMs: null, bytes: 0, error: error.name === 'AbortError' ? 'TIMEOUT' : (error.cause?.code || error.code || 'NETWORK_ERROR') };
  } finally {
    clearTimeout(timer);
  }
}

async function probeSpeedTestServer(server, dependencies = {}) {
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  try {
    validateSpeedTestServer(server);
    const cacheToken = dependencies.cacheToken || makeCacheToken(makeRandomBytes);
    const pingUrl = (phase, index) => buildServerUrl(server, server.pingURL, {
      cors: 'true',
      dnspulse: `${cacheToken}-${phase}-${index}`,
    });
    const warmup = await measureHttpPing(pingUrl('warmup', 0), dependencies);
    if (!warmup.ok) return { ok: false, pingMs: null, samplesMs: [], bytesUsed: warmup.bytes || 0, error: warmup.error, server };

    const samplesMs = [];
    const sampleCount = Number.isInteger(dependencies.latencySampleCount)
      ? Math.max(1, Math.min(9, dependencies.latencySampleCount))
      : SERVER_PING_SAMPLE_COUNT;
    let bytesUsed = warmup.bytes || 0;
    let lastError = null;
    for (let index = 0; index < sampleCount; index += 1) {
      const sample = await measureHttpPing(pingUrl('ping', index), dependencies);
      bytesUsed += sample.bytes || 0;
      if (sample.ok && Number.isFinite(sample.ms)) samplesMs.push(sample.ms);
      else lastError = sample.error || lastError;
    }
    const pingMs = median(samplesMs);
    const minimumSuccessfulSamples = Math.ceil(sampleCount * (2 / 3));
    const reliableSamples = samplesMs.length >= minimumSuccessfulSamples;
    return {
      ok: pingMs !== null && reliableSamples,
      pingMs,
      samplesMs,
      bytesUsed,
      error: pingMs === null
        ? (lastError || 'NETWORK_ERROR')
        : (reliableSamples ? null : 'INSUFFICIENT_LATENCY_SAMPLES'),
      server,
    };
  } catch (error) {
    return { ok: false, pingMs: null, samplesMs: [], error: error.message || 'INVALID_SERVER', server };
  }
}

async function mapLimit(values, concurrency, worker) {
  const results = new Array(values.length);
  let nextIndex = 0;
  const workerCount = Math.min(values.length, Math.max(1, concurrency));
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= values.length) return;
      try {
        results[index] = await worker(values[index], index);
      } catch {
        results[index] = null;
      }
    }
  }));
  return results;
}

function normalizeSpeedTestLocation(location) {
  if (!location || typeof location !== 'object' || Array.isArray(location)) return null;
  const toCoordinate = (value) => {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim()) return Number(value);
    return Number.NaN;
  };
  const latitude = toCoordinate(location.latitude);
  const longitude = toCoordinate(location.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

function calculateDistanceKm(origin, destination) {
  const from = normalizeSpeedTestLocation(origin);
  const to = normalizeSpeedTestLocation(destination);
  if (!from || !to) return null;
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.max(0, Math.min(1, haversine))));
}

function getSpeedTestLatencyStats(samples, fallbackLatencyMs = null) {
  const values = (Array.isArray(samples) ? samples : [])
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b);
  if (!values.length && Number.isFinite(fallbackLatencyMs) && fallbackLatencyMs >= 0) values.push(fallbackLatencyMs);
  if (!values.length) return { latencyMedianMs: null, latencyIqrMs: null, selectionLatencyMs: null };
  const quantile = (fraction) => {
    const rank = (values.length - 1) * fraction;
    const lower = Math.floor(rank);
    const upper = Math.ceil(rank);
    return values[lower] + ((values[upper] - values[lower]) * (rank - lower));
  };
  const latencyMedianMs = median(values);
  const latencyIqrMs = values.length > 1 ? quantile(0.75) - quantile(0.25) : 0;
  return {
    latencyMedianMs,
    latencyIqrMs,
    // Keep the median robust to one outlier but slightly penalize unstable nodes.
    selectionLatencyMs: latencyMedianMs + (latencyIqrMs * 0.5),
  };
}

function normalizeSelectedSpeedServerId(value, servers = DEFAULT_SPEED_TEST_SERVERS) {
  if (value === null || value === undefined || value === '' || value === 'auto') return null;
  const selectedId = String(value).trim();
  if (!selectedId || selectedId.length > 64) throw new Error('INVALID_SPEED_TEST_SERVER_ID');
  const server = servers.find((candidate) => String(candidate.id) === selectedId);
  if (!server) throw new Error('INVALID_SPEED_TEST_SERVER_ID');
  return String(server.id);
}

function getSpeedTestServerCatalog(servers = DEFAULT_SPEED_TEST_SERVERS) {
  return servers.filter((server) => server && server.id !== undefined && typeof server.name === 'string').map((server) => ({
    id: String(server.id),
    name: String(server.name),
    sponsorName: typeof server.sponsorName === 'string' ? server.sponsorName : '',
    city: typeof server.city === 'string' ? server.city : null,
    cityRu: typeof server.cityRu === 'string' ? server.cityRu : null,
    country: typeof server.country === 'string' ? server.country : null,
    countryRu: typeof server.countryRu === 'string' ? server.countryRu : null,
    countryCode: typeof server.countryCode === 'string' ? server.countryCode : null,
    latitude: Number.isFinite(server.latitude) ? server.latitude : null,
    longitude: Number.isFinite(server.longitude) ? server.longitude : null,
  }));
}

async function selectNearestSpeedTestServers(servers = DEFAULT_SPEED_TEST_SERVERS, dependencies = {}) {
  const probe = dependencies.probeServerImpl || probeSpeedTestServer;
  const location = normalizeSpeedTestLocation(dependencies.location);
  const preferredServerId = dependencies.preferredServerId == null ? null : String(dependencies.preferredServerId);
  const results = await mapLimit(servers, SERVER_SELECTION_CONCURRENCY, async (server, index) => {
    const result = await probe(server, dependencies);
    try { dependencies.onProbe?.(result, server, index); } catch { /* Selection progress is optional. */ }
    return result;
  });
  return results
    .filter((result) => result?.ok && Number.isFinite(result.pingMs) && result.pingMs >= 0)
    .map((result) => ({
      ...result,
      ...getSpeedTestLatencyStats(result.samplesMs, result.pingMs),
      distanceKm: location ? calculateDistanceKm(location, result.server) : null,
    }))
    .sort((a, b) => {
      const aPreferred = preferredServerId !== null && String(a.server?.id) === preferredServerId;
      const bPreferred = preferredServerId !== null && String(b.server?.id) === preferredServerId;
      if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;
      if (dependencies.sortByDistance && Number.isFinite(a.distanceKm) && Number.isFinite(b.distanceKm)
        && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      if (dependencies.sortByDistance && Number.isFinite(a.distanceKm) !== Number.isFinite(b.distanceKm)) {
        return Number.isFinite(a.distanceKm) ? -1 : 1;
      }
      return a.selectionLatencyMs - b.selectionLatencyMs
        || a.pingMs - b.pingMs
        || String(a.server?.name || '').localeCompare(String(b.server?.name || ''));
    });
}

function selectAutomaticSpeedTestCandidates(probes, location = null) {
  const available = Array.isArray(probes) ? probes.filter((probe) => probe?.ok && probe.server) : [];
  const candidates = [];
  const add = (probe) => {
    if (!probe || candidates.some((candidate) => String(candidate.server?.id) === String(probe.server?.id))) return;
    candidates.push(probe);
  };
  available.slice(0, AUTOMATIC_LATENCY_LEADER_COUNT).forEach(add);
  if (normalizeSpeedTestLocation(location)) {
    const nearest = [...available]
      .filter((probe) => Number.isFinite(probe.distanceKm))
      .sort((a, b) => a.distanceKm - b.distanceKm || a.selectionLatencyMs - b.selectionLatencyMs)[0];
    add(nearest);
  }
  for (const probe of available) {
    if (candidates.length >= AUTOMATIC_SERVER_CANDIDATE_LIMIT) break;
    add(probe);
  }
  return candidates.slice(0, AUTOMATIC_SERVER_CANDIDATE_LIMIT);
}

async function getAvailableSpeedTestServers(options = {}) {
  const servers = Array.isArray(options.servers) ? options.servers : DEFAULT_SPEED_TEST_SERVERS;
  const location = normalizeSpeedTestLocation(options.location);
  const ipFamily = normalizeSpeedTestIpFamily(options.ipFamily);
  const sourceAddress = options.sourceAddress || null;
  const probes = await selectNearestSpeedTestServers(servers, {
    ...options,
    fetchImpl: options.fetchImpl || getSpeedTestFetch(ipFamily, sourceAddress),
    location,
    sortByDistance: Boolean(location),
  });
  const catalog = new Map(getSpeedTestServerCatalog(servers).map((server) => [server.id, server]));
  return probes.flatMap((probe) => {
    const serverId = probe?.server?.id;
    const server = serverId === undefined ? null : catalog.get(String(serverId));
    if (!server) return [];
    return [{
      ...server,
      available: true,
      httpLatencyMs: probe.pingMs,
      httpLatencyIqrMs: Number.isFinite(probe.latencyIqrMs) ? probe.latencyIqrMs : 0,
      selectionLatencyMs: Number.isFinite(probe.selectionLatencyMs) ? probe.selectionLatencyMs : probe.pingMs,
      distanceKm: Number.isFinite(probe.distanceKm) ? probe.distanceKm : null,
      sampleCount: Array.isArray(probe.samplesMs) ? probe.samplesMs.length : 0,
    }];
  });
}

function normalizeIcmpPing(result) {
  if (!result || typeof result !== 'object') return null;
  return {
    tested: Boolean(result.tested),
    reachable: Boolean(result.reachable),
    ms: Number.isFinite(result.ms) ? result.ms : null,
    p50Ms: Number.isFinite(result.p50Ms) ? result.p50Ms : (Number.isFinite(result.ms) ? result.ms : null),
    p95Ms: Number.isFinite(result.p95Ms) ? result.p95Ms : null,
    minMs: Number.isFinite(result.minMs) ? result.minMs : null,
    maxMs: Number.isFinite(result.maxMs) ? result.maxMs : null,
    jitterMs: Number.isFinite(result.jitterMs) ? result.jitterMs : null,
    meanJitterMs: Number.isFinite(result.meanJitterMs) ? result.meanJitterMs : null,
    samplesMs: Array.isArray(result.samplesMs) ? result.samplesMs.filter(Number.isFinite).slice(0, 240) : [],
    packetSamples: Array.isArray(result.packetSamples) ? result.packetSamples.slice(0, 240) : [],
    replies: Number.isInteger(result.replies) ? result.replies : 0,
    attempts: Number.isInteger(result.attempts) ? result.attempts : 3,
    lossPercent: Number.isFinite(result.lossPercent) ? result.lossPercent : null,
    errorCode: result.errorCode || null,
    error: result.error || null,
  };
}

async function measureIcmpPing(host, pingImpl, options = {}) {
  if (!host || typeof pingImpl !== 'function') return null;
  const settings = {
    attempts: Math.max(1, Math.min(240, Math.floor(Number(options.attempts) || 3))),
    timeoutMs: Math.max(100, Number(options.timeoutMs) || 1000),
    ...(Number.isFinite(options.intervalMs) ? { intervalMs: options.intervalMs } : {}),
    ...(typeof options.sourceAddress === 'string' ? { sourceAddress: options.sourceAddress } : {}),
  };
  try {
    return normalizeIcmpPing(await pingImpl(host, settings));
  } catch (error) {
    return {
      tested: true,
      reachable: false,
      ms: null,
      p50Ms: null,
      p95Ms: null,
      minMs: null,
      maxMs: null,
      replies: 0,
      attempts: settings.attempts,
      lossPercent: null,
      errorCode: error?.code || 'PING_FAILED',
      error: error?.message || 'ICMP ping failed.',
    };
  }
}

function buildCloudflareAdapter(host, cacheToken) {
  const serverHost = new URL(host).hostname;
  const makeQueryUrl = (path, query = {}) => {
    const url = new URL(path, `${host.replace(/\/$/, '')}/`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
    return url.toString();
  };
  return {
    kind: 'cloudflare',
    provider: 'Cloudflare fallback',
    serverId: 'cloudflare-anycast',
    serverName: 'Cloudflare edge (automatic routing)',
    serverSponsor: 'Cloudflare',
    serverHost,
    serverProtocol: new URL(host).protocol,
    serverPort: Number(new URL(host).port) || (new URL(host).protocol === 'https:' ? 443 : 80),
    usesMiBChunks: false,
    makePingRequest: (phase, index) => ({
      url: makeQueryUrl('__down', { bytes: 1, t: `${cacheToken}-${phase}-${index}` }),
      init: { method: 'GET', headers: commonHeaders() },
    }),
    makeDownloadRequest: (bytes, phase, index) => ({
      url: makeQueryUrl('__down', { bytes, t: `${cacheToken}-${phase}-${index}` }),
      init: { method: 'GET', headers: commonHeaders() },
    }),
    makeUploadRequest: (body, phase, index) => ({
      url: makeQueryUrl('__up', { t: `${cacheToken}-${phase}-${index}` }),
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-cache' },
        body,
      },
    }),
  };
}

function buildLibreSpeedAdapter(probe, cacheToken, serverSelection) {
  const server = validateSpeedTestServer(probe.server);
  const serverBase = normalizeServerBase(server);
  return {
    kind: 'librespeed',
    provider: serverSelection === 'custom' ? 'User-supplied LibreSpeed server' : 'LibreSpeed-compatible public server',
    serverId: String(server.id || ''),
    serverName: String(server.name || 'Community speed-test server'),
    serverSponsor: String(server.sponsorName || 'Independent server operator'),
    serverCity: typeof server.city === 'string' ? server.city : null,
    serverCityRu: typeof server.cityRu === 'string' ? server.cityRu : null,
    serverCountry: typeof server.country === 'string' ? server.country : null,
    serverCountryRu: typeof server.countryRu === 'string' ? server.countryRu : null,
    serverCountryCode: typeof server.countryCode === 'string' ? server.countryCode : null,
    serverDistanceKm: Number.isFinite(probe.distanceKm) ? probe.distanceKm : null,
    serverSelection,
    serverHost: serverBase.hostname,
    serverProtocol: serverBase.protocol,
    serverPort: Number(serverBase.port) || (serverBase.protocol === 'https:' ? 443 : 80),
    serverPingMs: probe.pingMs,
    usesMiBChunks: true,
    preflightLatency: {
      ok: true,
      ms: probe.pingMs,
      bytes: Array.isArray(probe.samplesMs) ? probe.samplesMs.length : 0,
      samplesMs: Array.isArray(probe.samplesMs) ? probe.samplesMs : [],
      error: null,
    },
    makePingRequest: (phase, index) => ({
      url: buildServerUrl(server, server.pingURL, { cors: 'true', dnspulse: `${cacheToken}-${phase}-${index}` }),
      init: { method: 'GET', headers: commonHeaders() },
    }),
    makeDownloadRequest: (bytes, phase, index) => ({
      url: buildServerUrl(server, server.dlURL, {
        ckSize: Math.max(1, Math.ceil(bytes / LIBRESPEED_CHUNK_BYTES)),
        cors: 'true',
        dnspulse: `${cacheToken}-${phase}-${index}`,
      }),
      init: { method: 'GET', headers: commonHeaders() },
    }),
    makeUploadRequest: (body, phase, index) => ({
      url: buildServerUrl(server, server.ulURL, { cors: 'true', dnspulse: `${cacheToken}-${phase}-${index}` }),
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-cache' },
        body,
      },
    }),
  };
}

function scoreAutomaticSpeedTestCandidate(probe, calibration) {
  const downloadMbps = Number.isFinite(calibration?.downloadMbps) && calibration.downloadMbps > 0 ? calibration.downloadMbps : null;
  const uploadMbps = Number.isFinite(calibration?.uploadMbps) && calibration.uploadMbps > 0 ? calibration.uploadMbps : null;
  if (downloadMbps === null && uploadMbps === null) return null;
  const throughputMbps = downloadMbps !== null && uploadMbps !== null
    ? Math.sqrt(downloadMbps * uploadMbps)
    : Math.max(downloadMbps || 0, uploadMbps || 0) * 0.5;
  const latencyMs = Number.isFinite(probe?.selectionLatencyMs)
    ? probe.selectionLatencyMs
    : (Number.isFinite(probe?.pingMs) ? probe.pingMs : 0);
  return throughputMbps / (1 + (Math.max(0, latencyMs) / 100));
}

async function calibrateAutomaticSpeedTestCandidate(probe, dependencies = {}) {
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const speedMode = normalizeSpeedTestMode(dependencies.speedMode);
  const selectionDownloadBytes = speedMode === 'quick' ? 524_288 : (speedMode === 'accurate' ? 2_097_152 : SELECTION_CALIBRATION_DOWNLOAD_BYTES);
  const selectionUploadBytes = speedMode === 'quick' ? 250_000 : (speedMode === 'accurate' ? 1_000_000 : SELECTION_CALIBRATION_UPLOAD_BYTES);
  const adapter = buildLibreSpeedAdapter(probe, makeCacheToken(makeRandomBytes), 'automatic');
  const runtimeDependencies = {
    fetchImpl: dependencies.fetchImpl || getSpeedTestFetch(dependencies.ipFamily, dependencies.sourceAddress),
    nowNs: dependencies.nowNs || defaultNowNs,
    onTrafficBytes: dependencies.onTrafficBytes,
  };
  const reportProgress = (direction) => {
    try { dependencies.onProgress?.({ phase: 'candidate-calibration', direction, serverId: adapter.serverId, serverName: adapter.serverName }); } catch { /* Progress is optional. */ }
  };
  reportProgress('download');
  const downloadRequest = adapter.makeDownloadRequest(selectionDownloadBytes, 'selection-download', 0);
  const download = await measureHttpTransfer(
    downloadRequest.url,
    downloadRequest.init,
    SELECTION_CALIBRATION_TIMEOUT_MS,
    runtimeDependencies,
  );
  reportProgress('upload');
  const randomPayload = makeRandomBytes(selectionUploadBytes);
  const uploadBody = Buffer.isBuffer(randomPayload) ? randomPayload : Buffer.from(randomPayload);
  const uploadRequest = adapter.makeUploadRequest(uploadBody, 'selection-upload', 0);
  const upload = await measureHttpTransfer(
    uploadRequest.url,
    uploadRequest.init,
    SELECTION_CALIBRATION_TIMEOUT_MS,
    { ...runtimeDependencies, expectedRequestBytes: uploadBody.length },
  );
  const baselineLatencyMs = Number.isFinite(probe.selectionLatencyMs) ? probe.selectionLatencyMs : probe.pingMs;
  const calibration = {
    downloadMbps: estimateTransferMbps(download, baselineLatencyMs),
    uploadMbps: estimateTransferMbps(upload, baselineLatencyMs),
    downloadBytes: download.bytes,
    uploadBytes: upload.bytes,
    downloadError: download.error,
    uploadError: upload.error,
  };
  return {
    probe,
    serverId: adapter.serverId,
    serverName: adapter.serverName,
    serverCity: adapter.serverCity,
    serverCityRu: adapter.serverCityRu,
    serverCountry: adapter.serverCountry,
    serverCountryRu: adapter.serverCountryRu,
    serverCountryCode: adapter.serverCountryCode,
    distanceKm: Number.isFinite(probe.distanceKm) ? probe.distanceKm : null,
    latencyMs: probe.pingMs,
    latencyIqrMs: Number.isFinite(probe.latencyIqrMs) ? probe.latencyIqrMs : 0,
    selectionLatencyMs: baselineLatencyMs,
    ...calibration,
    dataBytes: calibration.downloadBytes + calibration.uploadBytes,
    qualityScore: scoreAutomaticSpeedTestCandidate(probe, calibration),
  };
}

function makeAutomaticSelectionDiagnostics(calibrations, selectedServerId = null) {
  const candidates = (Array.isArray(calibrations) ? calibrations : []).map((candidate) => ({
    serverId: String(candidate.serverId),
    serverName: candidate.serverName,
    city: candidate.serverCity,
    cityRu: candidate.serverCityRu,
    country: candidate.serverCountry,
    countryRu: candidate.serverCountryRu,
    countryCode: candidate.serverCountryCode,
    distanceKm: candidate.distanceKm,
    latencyMs: candidate.latencyMs,
    latencyIqrMs: candidate.latencyIqrMs,
    selectionLatencyMs: candidate.selectionLatencyMs,
    downloadMbps: candidate.downloadMbps,
    uploadMbps: candidate.uploadMbps,
    qualityScore: candidate.qualityScore,
    dataBytes: candidate.dataBytes,
    selected: selectedServerId !== null && String(candidate.serverId) === String(selectedServerId),
  }));
  return {
    strategy: 'calibrated-shortlist-v1',
    scoreFormula: 'geometric-mean-throughput / (1 + (median-http-latency + 0.5 × latency-IQR) / 100 ms)',
    candidateCount: candidates.length,
    selectedServerId: selectedServerId === null ? null : String(selectedServerId),
    candidates,
  };
}

async function measureLatencySnapshot(adapter, dependencies, phase, sampleCount = LATENCY_SAMPLE_COUNT) {
  const latencySamples = [];
  const responseSamplesMs = [];
  let bytesUsed = 0;
  let latencyError = null;
  for (let index = 0; index < sampleCount; index += 1) {
    const request = adapter.makePingRequest(phase, index);
    const sample = await measureHttpTransfer(request.url, request.init, LATENCY_TIMEOUT_MS, dependencies);
    bytesUsed += sample.responseBytes || 0;
    const ttfbMs = Number.isFinite(sample.ttfbMs) ? sample.ttfbMs : sample.ms;
    if (sample.ok && Number.isFinite(ttfbMs)) {
      latencySamples.push(ttfbMs);
      if (Number.isFinite(sample.ms)) responseSamplesMs.push(sample.ms);
    } else latencyError = sample.error || latencyError;
  }
  const latencyMs = median(latencySamples);
  return {
    ok: latencyMs !== null,
    ms: latencyMs,
    ttfbMs: latencyMs,
    totalResponseMs: median(responseSamplesMs),
    bytes: bytesUsed,
    samplesMs: latencySamples,
    error: latencyMs == null ? (latencyError || 'NETWORK_ERROR') : null,
  };
}

async function measureCloudflareLatency(adapter, dependencies, sampleCount = LATENCY_SAMPLE_COUNT) {
  const warmupRequest = adapter.makePingRequest('warmup', 0);
  const warmup = await measureHttpTransfer(warmupRequest.url, warmupRequest.init, LATENCY_TIMEOUT_MS, dependencies);
  const latency = await measureLatencySnapshot(adapter, dependencies, 'latency', sampleCount);
  latency.bytesUsed = (warmup.responseBytes || 0) + latency.bytes;
  if (!latency.ok) latency.error = latency.error || warmup.error || 'NETWORK_ERROR';
  return latency;
}

async function measureLatencyUnderLoad(adapter, dependencies, phase, sampleCount = 1) {
  const measurements = await measureLatencySnapshot(adapter, dependencies, phase, sampleCount);
  return {
    ok: measurements.ok,
    ms: measurements.ms,
    ttfbMs: measurements.ttfbMs,
    samplesMs: measurements.samplesMs,
    bytesUsed: measurements.bytes,
    error: measurements.error,
  };
}

async function runSpeedTestForAdapter(adapter, dependencies = {}) {
  const ipFamily = normalizeSpeedTestIpFamily(dependencies.ipFamily);
  const streamCount = normalizeSpeedTestStreamCount(dependencies.streamCount);
  const speedMode = normalizeSpeedTestMode(dependencies.speedMode);
  const modeConfig = SPEED_TEST_MODE_CONFIG[speedMode];
  const maxDataMb = normalizeSpeedTestDataLimitMb(dependencies.maxDataMb);
  const sourceAddress = dependencies.sourceAddress || null;
  const budgetBytes = normalizeSpeedTestBudgetBytes(dependencies.budgetBytes, maxDataMb);
  const calibrationBytes = modeConfig.calibrationBytes;
  const fullDuplex = Boolean(dependencies.fullDuplex);
  const loadLatencySamples = speedMode === 'quick' ? 1 : modeConfig.latencySamples;
  const latencyProbeCount = (adapter.preflightLatency ? 0 : (1 + modeConfig.latencySamples))
    + (fullDuplex ? loadLatencySamples : loadLatencySamples * 2)
    + modeConfig.latencySamples;
  const latencyReserveBytes = latencyProbeCount * 1024;
  const dataBudget = planSpeedTestDataBudget(
    maxDataMb,
    streamCount,
    dependencies.selectionCalibrationBytes,
    { dataLimitBytes: budgetBytes, calibrationBytes, latencyReserveBytes, calibrationResponseReserveBytes: 1024 },
  );
  const { dataLimitBytes: maxDataBytes, downloadBudget, uploadBudget } = dataBudget;
  if (dataBudget.transferBudgetBytes < 200_000
    || (adapter.usesMiBChunks && downloadBudget < LIBRESPEED_CHUNK_BYTES)) {
    throw new Error('SPEED_TEST_BUDGET_TOO_SMALL');
  }
  const fetchImpl = dependencies.fetchImpl || getSpeedTestFetch(ipFamily, sourceAddress);
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const onProgress = typeof dependencies.onProgress === 'function' ? dependencies.onProgress : null;
  const emitProgress = (event) => {
    try { onProgress?.(event); } catch { /* Progress reporting must not affect the test result. */ }
  };
  let trafficBytesUsed = 0;
  const trackTraffic = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    trafficBytesUsed += bytes;
    try { dependencies.onTrafficBytes?.(bytes); } catch { /* Traffic accounting must not interrupt the test. */ }
    emitProgress({ phase: 'traffic', trafficBytesUsed: trafficBytesUsed + (dependencies.priorTrafficBytes || 0) });
  };
  const runtimeDependencies = { fetchImpl, nowNs, onTrafficBytes: trackTraffic };
  const connectionTimings = dependencies.connectionTimings
    || (dependencies.connectionTimingImpl
      ? await dependencies.connectionTimingImpl(adapter.serverHost, { ipFamily, sourceAddress, port: adapter.serverPort, secure: adapter.serverProtocol === 'https:' })
      : (!dependencies.fetchImpl
        ? await measureConnectionTimings(adapter.serverHost, {
          ipFamily,
          sourceAddress,
          port: adapter.serverPort,
          secure: adapter.serverProtocol === 'https:',
          nowNs,
        })
        : null));
  const icmpPingPromise = measureIcmpPing(adapter.serverHost, dependencies.pingImpl, { sourceAddress });
  emitProgress({ phase: 'latency', serverId: adapter.serverId });
  const latency = adapter.preflightLatency || await measureCloudflareLatency(adapter, runtimeDependencies, modeConfig.latencySamples);
  const latencyMs = latency.ms;

  emitProgress({ phase: 'calibration', direction: 'download', serverId: adapter.serverId });
  const downloadCalibrationRequest = adapter.makeDownloadRequest(calibrationBytes, 'download-calibration', 0);
  const downloadCalibration = await measureHttpTransfer(
    downloadCalibrationRequest.url,
    downloadCalibrationRequest.init,
    CALIBRATION_TIMEOUT_MS,
    runtimeDependencies,
  );
  emitProgress({ phase: 'calibration', direction: 'upload', serverId: adapter.serverId });
  const uploadCalibrationPayload = makeRandomBytes(calibrationBytes);
  const uploadCalibrationBody = Buffer.isBuffer(uploadCalibrationPayload) ? uploadCalibrationPayload : Buffer.from(uploadCalibrationPayload);
  const uploadCalibrationRequest = adapter.makeUploadRequest(uploadCalibrationBody, 'upload-calibration', 0);
  const uploadCalibration = await measureHttpTransfer(
    uploadCalibrationRequest.url,
    uploadCalibrationRequest.init,
    CALIBRATION_TIMEOUT_MS,
    { ...runtimeDependencies, expectedRequestBytes: uploadCalibrationBody.length },
  );
  const calibration = {
    downloadMbps: estimateTransferMbps(downloadCalibration, latencyMs),
    uploadMbps: estimateTransferMbps(uploadCalibration, latencyMs),
    downloadBytes: downloadCalibration.bytes,
    uploadBytes: uploadCalibration.bytes,
    downloadError: downloadCalibration.error,
    uploadError: uploadCalibration.error,
  };

  const metadata = {
    checkedAt: new Date().toISOString(),
    ipFamily,
    sourceAddress,
    streamCount,
    speedMode,
    fullDuplex,
    maxDataMb,
    provider: adapter.provider,
    serverId: adapter.serverId,
    serverName: adapter.serverName,
    serverSponsor: adapter.serverSponsor,
    serverPingMs: Number.isFinite(adapter.serverPingMs) ? adapter.serverPingMs : latencyMs,
    serverCity: adapter.serverCity || null,
    serverCityRu: adapter.serverCityRu || null,
    serverCountry: adapter.serverCountry || null,
    serverCountryRu: adapter.serverCountryRu || null,
    serverCountryCode: adapter.serverCountryCode || null,
    serverDistanceKm: Number.isFinite(adapter.serverDistanceKm) ? adapter.serverDistanceKm : null,
    serverSelection: adapter.kind === 'librespeed'
      ? (adapter.serverSelection || 'automatic')
      : 'cloudflare-anycast-fallback',
    serverSelectionStrategy: adapter.kind === 'librespeed'
      ? (adapter.serverSelection === 'custom' ? 'user-supplied-custom-server' : (adapter.serverSelection === 'manual' ? 'manual' : 'calibrated-shortlist-v1'))
      : 'cloudflare-anycast',
  };
  if (adapter.kind === 'librespeed' && !downloadCalibration.ok && !uploadCalibration.ok) {
    return {
      ...metadata,
      icmpPing: await icmpPingPromise,
      latencyMs,
      downloadMbps: null,
      uploadMbps: null,
      downloadBytes: 0,
      uploadBytes: 0,
      dataLimitBytes: maxDataBytes,
      totalDataBytes: trafficBytesUsed,
      calibration,
      latency,
      connectionTimings: { ...connectionTimings, httpTtfbMs: latencyMs },
      download: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: streamCount, completedStreams: 0 },
      upload: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: streamCount, completedStreams: 0 },
      calibrationFailed: true,
    };
  }

  const downloadMinimumBytes = Math.max(1, Math.min(MIN_DOWNLOAD_BYTES, downloadBudget));
  const uploadMinimumBytes = Math.max(1, Math.min(MIN_UPLOAD_BYTES, uploadBudget));
  const downloadSize = chooseTransferSize(
    calibration.downloadMbps,
    streamCount,
    modeConfig.targetMs,
    downloadMinimumBytes,
    Math.max(downloadMinimumBytes, downloadBudget),
  );
  const uploadSize = chooseTransferSize(
    calibration.uploadMbps,
    streamCount,
    modeConfig.targetMs,
    uploadMinimumBytes,
    Math.max(uploadMinimumBytes, uploadBudget),
  );
  const downloadPlan = adapter.usesMiBChunks
    ? planChunkedDownload(Math.min(downloadSize.totalBytes, downloadBudget), streamCount)
    : { ...downloadSize, streams: streamCount };
  const uploadPlan = { ...uploadSize, streams: streamCount };
  const downloadTimeoutMs = getBatchTimeoutMs(downloadPlan.totalBytes, calibration.downloadMbps, latencyMs);
  const uploadTimeoutMs = getBatchTimeoutMs(uploadPlan.totalBytes, calibration.uploadMbps, latencyMs);
  const downloadRequests = Array.from({ length: downloadPlan.streams }, (_, index) => adapter.makeDownloadRequest(
    downloadPlan.bytesPerStream,
    'download',
    index,
  ));
  const uploadRequests = Array.from({ length: uploadPlan.streams }, (_, index) => {
    const request = adapter.makeUploadRequest(
      onProgress ? null : makeRandomBytes(uploadPlan.bytesPerStream),
      'upload',
      index,
    );
    if (!onProgress) return request;
    return {
      ...request,
      bodyBytes: uploadPlan.bytesPerStream,
      bodyFactory: (onBytes) => createStreamingUploadBody(uploadPlan.bytesPerStream, makeRandomBytes, onBytes),
    };
  });
  const batchDependencies = (direction) => ({
    ...runtimeDependencies,
    direction,
    onProgress: onProgress ? (progress) => emitProgress({ phase: direction, ...progress }) : undefined,
  });
  const emitBatchStart = (phase, streams) => emitProgress({
    phase,
    direction: phase,
    elapsedMs: 0,
    currentMbps: 0,
    averageMbps: 0,
    bytes: 0,
    streams,
    completedStreams: 0,
    fullDuplex,
  });
  emitBatchStart('download', downloadPlan.streams);
  emitBatchStart('upload', uploadPlan.streams);

  let download;
  let upload;
  let downloadLoadLatency;
  let uploadLoadLatency;
  let downloadLoadIcmp;
  let uploadLoadIcmp;
  if (fullDuplex) {
    const [downloadResult, uploadResult, duplexLatency, duplexIcmp] = await Promise.all([
      measureHttpBatch(downloadRequests, downloadTimeoutMs, batchDependencies('download')),
      measureHttpBatch(uploadRequests, uploadTimeoutMs, batchDependencies('upload')),
      measureLatencyUnderLoad(adapter, runtimeDependencies, 'duplex-load-latency', loadLatencySamples),
      measureIcmpPing(adapter.serverHost, dependencies.pingImpl, { attempts: 5, timeoutMs: 1000, intervalMs: 500 }),
    ]);
    download = downloadResult;
    upload = uploadResult;
    downloadLoadLatency = { ...duplexLatency, concurrentDirections: ['download', 'upload'] };
    uploadLoadLatency = { ...duplexLatency, concurrentDirections: ['download', 'upload'] };
    downloadLoadIcmp = duplexIcmp;
    uploadLoadIcmp = duplexIcmp;
  } else {
    [download, downloadLoadLatency, downloadLoadIcmp] = await Promise.all([
      measureHttpBatch(downloadRequests, downloadTimeoutMs, batchDependencies('download')),
      measureLatencyUnderLoad(adapter, runtimeDependencies, 'download-load-latency', loadLatencySamples),
      measureIcmpPing(adapter.serverHost, dependencies.pingImpl, { attempts: 5, timeoutMs: 1000, intervalMs: 500 }),
    ]);
    [upload, uploadLoadLatency, uploadLoadIcmp] = await Promise.all([
      measureHttpBatch(uploadRequests, uploadTimeoutMs, batchDependencies('upload')),
      measureLatencyUnderLoad(adapter, runtimeDependencies, 'upload-load-latency', loadLatencySamples),
      measureIcmpPing(adapter.serverHost, dependencies.pingImpl, { attempts: 5, timeoutMs: 1000, intervalMs: 500 }),
    ]);
  }
  const afterLoadLatency = await measureLatencySnapshot(adapter, runtimeDependencies, 'after-load-latency', modeConfig.latencySamples);

  const baseIcmpPing = await icmpPingPromise;
  const baselinePingP95Ms = Number.isFinite(baseIcmpPing?.p95Ms) ? baseIcmpPing.p95Ms : baseIcmpPing?.ms;
  const bufferbloatDelta = (loaded) => {
    const loadedP95 = Number.isFinite(loaded?.p95Ms) ? loaded.p95Ms : loaded?.ms;
    return Number.isFinite(loadedP95) && Number.isFinite(baselinePingP95Ms) ? Math.max(0, loadedP95 - baselinePingP95Ms) : null;
  };
  const downloadBufferbloatMs = bufferbloatDelta(downloadLoadIcmp);
  const uploadBufferbloatMs = bufferbloatDelta(uploadLoadIcmp);
  const maxBufferbloatMs = [downloadBufferbloatMs, uploadBufferbloatMs].filter(Number.isFinite).length
    ? Math.max(...[downloadBufferbloatMs, uploadBufferbloatMs].filter(Number.isFinite))
    : null;
  const result = {
    ...metadata,
    icmpPing: baseIcmpPing ? {
      ...baseIcmpPing,
      underDownloadLoad: downloadLoadIcmp,
      underUploadLoad: uploadLoadIcmp,
    } : null,
    bufferbloat: {
      baselineP95Ms: Number.isFinite(baselinePingP95Ms) ? baselinePingP95Ms : null,
      underDownloadP95Ms: Number.isFinite(downloadLoadIcmp?.p95Ms) ? downloadLoadIcmp.p95Ms : downloadLoadIcmp?.ms ?? null,
      underUploadP95Ms: Number.isFinite(uploadLoadIcmp?.p95Ms) ? uploadLoadIcmp.p95Ms : uploadLoadIcmp?.ms ?? null,
      downloadDeltaMs: downloadBufferbloatMs,
      uploadDeltaMs: uploadBufferbloatMs,
      maximumDeltaMs: maxBufferbloatMs,
      estimate: maxBufferbloatMs === null ? 'unavailable' : (maxBufferbloatMs < 20 ? 'low' : (maxBufferbloatMs < 60 ? 'moderate' : 'high')),
    },
    connectionTimings: { ...connectionTimings, httpTtfbMs: latencyMs },
    latencyMs,
    httpTtfbMs: latencyMs,
    downloadMbps: download.mbps,
    uploadMbps: upload.mbps,
    downloadBytes: download.bytes,
    uploadBytes: upload.bytes,
    calibration,
    latency: {
      ...latency,
      baselineMs: latencyMs,
      underDownloadLoad: downloadLoadLatency,
      underUploadLoad: uploadLoadLatency,
      afterLoad: afterLoadLatency,
    },
    dataLimitBytes: maxDataBytes,
    budgetBytes,
    totalDataBytes: trafficBytesUsed,
    download: { ...download, targetBytes: downloadPlan.totalBytes, timeoutMs: downloadTimeoutMs },
    upload: { ...upload, targetBytes: uploadPlan.totalBytes, timeoutMs: uploadTimeoutMs },
    note: adapter.kind === 'librespeed'
      ? (adapter.serverSelection === 'manual'
        ? 'The test used the public LibreSpeed server selected manually. ICMP ping is measured separately when available and may be blocked. Download and upload are calibrated separately. Test traffic and a random upload payload go to the selected server operator. HTTP latency is not ICMP ping; results can be limited by the network route or server load and do not represent a guaranteed line maximum.'
        : (adapter.serverSelection === 'custom'
          ? 'The test used a user-supplied LibreSpeed-compatible HTTPS server. Download and upload are calibrated separately. Test traffic and a random upload payload go to that server operator. ICMP ping is measured separately when available and may be blocked; HTTP latency is not ICMP ping. Results depend on the route and server load and do not represent a guaranteed line maximum.'
          : 'Automatic selection briefly calibrates up to three nodes (fewer when the remaining data budget is tight): the two most promising by median-and-spread HTTP latency and, when location is available, the nearest reachable node. It selects by calibrated download/upload throughput balanced against stable HTTP latency, then runs the full measurement on that node. Candidate calibration and retry traffic is included in the shared run budget. ICMP ping is measured separately when available and may be blocked. HTTP latency is not ICMP ping; results depend on the route and server load and do not represent a guaranteed line maximum.'))
      : 'Download and upload are calibrated separately. Cloudflare was used as a fallback because no bundled LibreSpeed community server could be reached and calibrated. Its endpoint uses automatic network routing; ICMP ping is measured separately when available, HTTP latency is not ICMP ping, and results can be limited by the route or endpoint.'
  };
  emitProgress({
    phase: 'complete',
    downloadMbps: result.downloadMbps,
    uploadMbps: result.uploadMbps,
    downloadBytes: result.downloadBytes,
    uploadBytes: result.uploadBytes,
  });
  return result;
}

async function runInternetSpeedTest(dependencies = {}) {
  const ipFamily = normalizeSpeedTestIpFamily(dependencies.ipFamily);
  const streamCount = normalizeSpeedTestStreamCount(dependencies.streamCount);
  const maxDataMb = normalizeSpeedTestDataLimitMb(dependencies.maxDataMb);
  const speedMode = normalizeSpeedTestMode(dependencies.speedMode);
  const fullDuplex = Boolean(dependencies.fullDuplex);
  const sourceAddress = dependencies.sourceAddress || null;
  const budgetBytes = normalizeSpeedTestBudgetBytes(dependencies.budgetBytes, maxDataMb);
  const customServer = dependencies.customServer
    ? validateSpeedTestServer(dependencies.customServer)
    : (dependencies.customServerUrl ? normalizeCustomSpeedTestServer(dependencies.customServerUrl) : null);
  const cpuStartedAt = process.cpuUsage();
  const wallStartedAt = process.hrtime.bigint();
  const withCpuUsage = (result) => {
    const wallMs = Math.max(1, Number(process.hrtime.bigint() - wallStartedAt) / 1_000_000);
    const cpu = process.cpuUsage(cpuStartedAt);
    const cpuPercent = ((cpu.user + cpu.system) / 1000 / wallMs) * 100;
    return { ...result, serverCpuPercent: Number.isFinite(cpuPercent) ? Math.max(0, Math.min(100, cpuPercent)) : null };
  };
  const fetchImpl = dependencies.fetchImpl || getSpeedTestFetch(ipFamily, sourceAddress);
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const onProgress = typeof dependencies.onProgress === 'function' ? dependencies.onProgress : null;
  const emitProgress = (event) => {
    try { onProgress?.(event); } catch { /* Progress reporting must not affect server selection. */ }
  };
  let totalTrafficBytesUsed = 0;
  const trackTraffic = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    totalTrafficBytesUsed += bytes;
    emitProgress({ phase: 'traffic', trafficBytesUsed: totalTrafficBytesUsed, dataLimitBytes: budgetBytes });
  };
  const host = dependencies.host || SPEED_TEST_HOST;
  const servers = Array.isArray(dependencies.servers) ? dependencies.servers : DEFAULT_SPEED_TEST_SERVERS;
  const location = normalizeSpeedTestLocation(dependencies.location);
  const selectedServerId = normalizeSelectedSpeedServerId(dependencies.selectedServerId, servers);
  if (customServer && selectedServerId) throw new Error('CUSTOM_SERVER_CANNOT_USE_BUNDLED_SERVER_ID');
  const useCommunityServers = !customServer && !dependencies.host && dependencies.useCommunityServers !== false;
  const modeConfig = SPEED_TEST_MODE_CONFIG[speedMode];
  let checkedServers = 0;
  let availableServers = 0;
  const reportServerProbe = (probe) => {
    checkedServers += 1;
    if (probe?.ok) availableServers += 1;
    emitProgress({
      phase: 'selection',
      checkedServers,
      totalServers: selectedServerId ? 1 : (useCommunityServers ? servers.length : null),
      availableServers,
      serverId: probe?.server?.id == null ? null : String(probe.server.id),
      serverName: probe?.server?.name || null,
      serverLatencyMs: Number.isFinite(probe?.pingMs) ? probe.pingMs : null,
    });
  };
  const runtimeDependencies = {
    fetchImpl,
    nowNs,
    ipFamily,
    sourceAddress,
    streamCount,
    speedMode,
    latencySampleCount: modeConfig.latencySamples,
    fullDuplex,
    maxDataMb,
    budgetBytes,
    randomBytes: makeRandomBytes,
    probeServerImpl: dependencies.probeServerImpl,
    pingImpl: dependencies.pingImpl,
    onTrafficBytes: trackTraffic,
    connectionTimingImpl: dependencies.connectionTimingImpl || (!dependencies.fetchImpl ? measureConnectionTimings : undefined),
    onProgress: onProgress ? emitProgress : undefined,
  };
  emitProgress({
    phase: 'selection',
    checkedServers: 0,
    totalServers: selectedServerId ? 1 : (useCommunityServers ? servers.length : null),
    availableServers: 0,
  });

  if (customServer) {
    const [probe] = await selectNearestSpeedTestServers([customServer], {
      ...runtimeDependencies,
      location,
      onProbe: reportServerProbe,
    });
    if (!probe) {
      const error = new Error('The custom speed-test server did not respond to its availability check.');
      error.status = 503;
      error.code = 'CUSTOM_SPEED_TEST_SERVER_UNAVAILABLE';
      throw error;
    }
    const adapter = buildLibreSpeedAdapter(probe, makeCacheToken(makeRandomBytes), 'custom');
    const customResult = await runSpeedTestForAdapter(adapter, {
      ...runtimeDependencies,
      selectionCalibrationBytes: totalTrafficBytesUsed,
    });
    if (customResult.calibrationFailed) {
      const error = new Error('The custom server did not pass download/upload calibration.');
      error.status = 503;
      error.code = 'CUSTOM_SPEED_TEST_SERVER_CALIBRATION_FAILED';
      throw error;
    }
    return withCpuUsage({ ...customResult, totalDataBytes: totalTrafficBytesUsed, dataLimitBytes: budgetBytes, budgetBytes });
  }

  if (selectedServerId) {
    if (!useCommunityServers) throw new Error('Manual selection requires a bundled community speed-test server.');
    const selectedServer = servers.find((server) => String(server.id) === selectedServerId);
    const [probe] = await selectNearestSpeedTestServers(selectedServer ? [selectedServer] : [], {
      ...runtimeDependencies,
      location,
      onProbe: reportServerProbe,
    });
    if (!probe) {
      const error = new Error('Выбранный тестовый узел больше не отвечает на проверку доступности. Обновите список или выберите другой узел.');
      error.status = 503;
      error.code = 'SPEED_TEST_SERVER_UNAVAILABLE';
      throw error;
    }
    const adapter = buildLibreSpeedAdapter(probe, makeCacheToken(makeRandomBytes), 'manual');
    const result = await runSpeedTestForAdapter(adapter, {
      ...runtimeDependencies,
      selectionCalibrationBytes: totalTrafficBytesUsed,
    });
    if (result.calibrationFailed) {
      const error = new Error('Узел отвечает на проверку, но не прошёл калибровку загрузки и отдачи. Обновите список или выберите другой узел.');
      error.status = 503;
      error.code = 'SPEED_TEST_SERVER_CALIBRATION_FAILED';
      throw error;
    }
    return withCpuUsage({ ...result, totalDataBytes: totalTrafficBytesUsed, dataLimitBytes: budgetBytes, budgetBytes });
  }

  let automaticCandidateCalibrations = [];
  let selectionCalibrationBytesUsed = 0;
  let selectionDiagnostics = null;
  if (useCommunityServers) {
    const latencyRankedServers = await selectNearestSpeedTestServers(servers, {
      ...runtimeDependencies,
      location,
      onProbe: reportServerProbe,
    });
    const effectiveCandidateLimit = budgetBytes < 15_000_000 ? 1 : modeConfig.candidateLimit;
    const candidates = selectAutomaticSpeedTestCandidates(latencyRankedServers, location).slice(0, effectiveCandidateLimit);
    for (let index = 0; index < candidates.length; index += 1) {
      const probe = candidates[index];
      const calibration = await calibrateAutomaticSpeedTestCandidate(probe, {
        ...runtimeDependencies,
        onProgress: (event) => emitProgress({
          ...event,
          candidateIndex: index + 1,
          candidateCount: candidates.length,
          checkedServers,
          totalServers: servers.length,
          availableServers,
        }),
      });
      automaticCandidateCalibrations.push(calibration);
      selectionCalibrationBytesUsed += calibration.dataBytes;
    }
    const rankedCandidates = [...automaticCandidateCalibrations]
      .filter((candidate) => Number.isFinite(candidate.qualityScore))
      .sort((a, b) => b.qualityScore - a.qualityScore
        || a.selectionLatencyMs - b.selectionLatencyMs
        || (Number.isFinite(a.distanceKm) && Number.isFinite(b.distanceKm) ? a.distanceKm - b.distanceKm : 0));
    for (const candidate of rankedCandidates) {
      try {
        const adapter = buildLibreSpeedAdapter(candidate.probe, makeCacheToken(makeRandomBytes), 'automatic');
        const selectionBytesBeforeMain = totalTrafficBytesUsed;
        const communityResult = await runSpeedTestForAdapter(adapter, {
          ...runtimeDependencies,
          selectionCalibrationBytes: selectionBytesBeforeMain,
        });
        if (!communityResult.calibrationFailed) {
          selectionDiagnostics = makeAutomaticSelectionDiagnostics(automaticCandidateCalibrations, candidate.serverId);
          return withCpuUsage({
            ...communityResult,
            selectionDiagnostics,
            selectionCalibrationBytes: selectionBytesBeforeMain,
            totalDataBytes: totalTrafficBytesUsed,
            dataLimitBytes: budgetBytes,
            budgetBytes,
          });
        }
      } catch {
        // Try the next calibrated candidate if the best one fails the full calibration.
      }
    }
    selectionDiagnostics = makeAutomaticSelectionDiagnostics(automaticCandidateCalibrations);
  }

  emitProgress({ phase: 'fallback', serverId: 'cloudflare-anycast' });
  const fallbackAdapter = buildCloudflareAdapter(host, makeCacheToken(makeRandomBytes));
  const selectionBytesBeforeFallback = totalTrafficBytesUsed;
  const fallbackResult = await runSpeedTestForAdapter(fallbackAdapter, {
    ...runtimeDependencies,
    selectionCalibrationBytes: selectionBytesBeforeFallback,
  });
  if (selectionDiagnostics) {
    fallbackResult.selectionDiagnostics = selectionDiagnostics;
    fallbackResult.selectionCalibrationBytes = selectionBytesBeforeFallback;
  }
  return withCpuUsage({ ...fallbackResult, totalDataBytes: totalTrafficBytesUsed, dataLimitBytes: budgetBytes, budgetBytes });
}

module.exports = {
  AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES,
  AUTOMATIC_SERVER_CANDIDATE_LIMIT,
  CALIBRATION_BYTES,
  DEFAULT_SPEED_TEST_SERVERS,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  LIBRESPEED_CHUNK_BYTES,
  MAX_DOWNLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  SERVER_PING_SAMPLE_COUNT,
  SPEED_TEST_MODES,
  UPLOAD_STREAMS,
  buildServerUrl,
  calculateDistanceKm,
  chooseTransferSize,
  estimateTransferMbps,
  getAvailableSpeedTestServers,
  getSpeedTestLatencyStats,
  getBatchTimeoutMs,
  getSpeedTestFetch,
  getSpeedTestServerCatalog,
  measureConnectionTimings,
  measureHttpBatch,
  measureHttpPing,
  measureHttpTransfer,
  normalizeCustomSpeedTestServer,
  normalizeSpeedTestBudgetBytes,
  normalizeSpeedTestMode,
  normalizeSelectedSpeedServerId,
  normalizeSpeedTestDataLimitMb,
  normalizeSpeedTestIpFamily,
  normalizeSpeedTestLocation,
  normalizeSpeedTestStreamCount,
  planChunkedDownload,
  planSpeedTestDataBudget,
  probeSpeedTestServer,
  scoreAutomaticSpeedTestCandidate,
  selectAutomaticSpeedTestCandidates,
  summarizeSpeedSamples,
  runInternetSpeedTest,
  runSpeedTestForAdapter,
  selectNearestSpeedTestServers,
  validateSpeedTestServer,
};
