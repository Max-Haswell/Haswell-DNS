'use strict';

const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const { Agent, fetch: undiciFetch } = require('undici');
const { median } = require('./statistics');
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
const CALIBRATION_TIMEOUT_MS = 12_000;
const TRANSFER_TIMEOUT_MS = 25_000;
const LATENCY_TIMEOUT_MS = 6_000;
const FAMILY_AGENTS = new Map();
const ALLOWED_SPEED_TEST_STREAM_COUNTS = [1, 4, 8];
const ALLOWED_SPEED_TEST_DATA_LIMITS_MB = [25, 100, 360];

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

function getSpeedTestFetch(ipFamily = 'auto') {
  const family = normalizeSpeedTestIpFamily(ipFamily);
  if (family === 'auto') return fetch;
  if (!FAMILY_AGENTS.has(family)) FAMILY_AGENTS.set(family, new Agent({ connect: { family, autoSelectFamily: false } }));
  const dispatcher = FAMILY_AGENTS.get(family);
  return (url, options = {}) => undiciFetch(url, { ...options, dispatcher });
}

function defaultNowNs() {
  return process.hrtime.bigint();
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
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    const response = await fetchImpl(url, { ...init, cache: 'no-store', signal: controller.signal });
    if (!response.ok) {
      return { ok: false, ms: null, bytes: 0, responseBytes: 0, mbps: null, error: `HTTP_${response.status}` };
    }
    const isUpload = String(init.method || 'GET').toUpperCase() === 'POST';
    const responseBytes = await readResponseBody(response, dependencies.onResponseBytes);
    const bytes = isUpload
      ? (Number.isFinite(dependencies.expectedRequestBytes)
        ? dependencies.expectedRequestBytes
        : (Buffer.isBuffer(init.body) ? init.body.length : 0))
      : responseBytes;
    const ms = Number(nowNs() - startedAt) / 1_000_000;
    const ok = isUpload ? bytes > 0 : responseBytes > 0;
    return {
      ok,
      ms,
      bytes,
      responseBytes,
      mbps: ok && bytes > 0 && ms > 0 ? (bytes * 8) / ms / 1000 : null,
      error: ok ? null : 'EMPTY_RESPONSE',
    };
  } catch (error) {
    return {
      ok: false,
      ms: null,
      bytes: 0,
      responseBytes: 0,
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
    if (!onProgress) return;
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    transferredBytes += bytes;
    events.push({ at: nowNs(), bytes: transferredBytes });
    if (events.length > 2) {
      const cutoff = events[events.length - 1].at - windowNs;
      while (events.length > 2 && events[1].at < cutoff) events.shift();
    }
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

function planSpeedTestDataBudget(maxDataMb = 360, streamCount = DOWNLOAD_STREAMS) {
  const normalizedLimit = normalizeSpeedTestDataLimitMb(maxDataMb);
  const normalizedStreams = normalizeSpeedTestStreamCount(streamCount);
  const dataLimitBytes = normalizedLimit * 1_000_000;
  const calibrationReserveBytes = CALIBRATION_BYTES + LIBRESPEED_CHUNK_BYTES;
  const transferBudgetBytes = Math.max(2 * MIN_DOWNLOAD_BYTES, dataLimitBytes - calibrationReserveBytes);
  const rawDownloadBudget = Math.min(MAX_DOWNLOAD_BYTES, Math.floor(transferBudgetBytes * 0.6));
  const rawUploadBudget = Math.min(MAX_UPLOAD_BYTES, transferBudgetBytes - rawDownloadBudget);
  const downloadBudget = Math.floor(rawDownloadBudget / normalizedStreams) * normalizedStreams;
  const uploadBudget = Math.floor(rawUploadBudget / normalizedStreams) * normalizedStreams;
  return { maxDataMb: normalizedLimit, dataLimitBytes, transferBudgetBytes, downloadBudget, uploadBudget };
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
    await response.arrayBuffer();
    const ms = Number(nowNs() - startedAt) / 1_000_000;
    return { ok: response.ok, ms: response.ok && ms >= 0 ? ms : null, error: response.ok ? null : `HTTP_${response.status}` };
  } catch (error) {
    return { ok: false, ms: null, error: error.name === 'AbortError' ? 'TIMEOUT' : (error.cause?.code || error.code || 'NETWORK_ERROR') };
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
    if (!warmup.ok) return { ok: false, pingMs: null, samplesMs: [], error: warmup.error, server };

    const samplesMs = [];
    let lastError = null;
    for (let index = 0; index < SERVER_PING_SAMPLE_COUNT; index += 1) {
      const sample = await measureHttpPing(pingUrl('ping', index), dependencies);
      if (sample.ok && Number.isFinite(sample.ms)) samplesMs.push(sample.ms);
      else lastError = sample.error || lastError;
    }
    const pingMs = median(samplesMs);
    return {
      ok: pingMs !== null,
      pingMs,
      samplesMs,
      error: pingMs === null ? (lastError || 'NETWORK_ERROR') : null,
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
      return a.pingMs - b.pingMs || String(a.server?.name || '').localeCompare(String(b.server?.name || ''));
    });
}

async function getAvailableSpeedTestServers(options = {}) {
  const servers = Array.isArray(options.servers) ? options.servers : DEFAULT_SPEED_TEST_SERVERS;
  const location = normalizeSpeedTestLocation(options.location);
  const ipFamily = normalizeSpeedTestIpFamily(options.ipFamily);
  const probes = await selectNearestSpeedTestServers(servers, {
    ...options,
    fetchImpl: options.fetchImpl || getSpeedTestFetch(ipFamily),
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
    minMs: Number.isFinite(result.minMs) ? result.minMs : null,
    maxMs: Number.isFinite(result.maxMs) ? result.maxMs : null,
    replies: Number.isInteger(result.replies) ? result.replies : 0,
    attempts: Number.isInteger(result.attempts) ? result.attempts : 3,
    lossPercent: Number.isFinite(result.lossPercent) ? result.lossPercent : null,
    errorCode: result.errorCode || null,
    error: result.error || null,
  };
}

async function measureIcmpPing(host, pingImpl) {
  if (!host || typeof pingImpl !== 'function') return null;
  try {
    return normalizeIcmpPing(await pingImpl(host, { attempts: 3, timeoutMs: 1000 }));
  } catch (error) {
    return {
      tested: true,
      reachable: false,
      ms: null,
      minMs: null,
      maxMs: null,
      replies: 0,
      attempts: 3,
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
  return {
    kind: 'librespeed',
    provider: 'LibreSpeed-compatible public server',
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
    serverHost: normalizeServerBase(server).hostname,
    serverPingMs: probe.pingMs,
    usesMiBChunks: true,
    preflightLatency: {
      ok: true,
      ms: probe.pingMs,
      bytes: probe.samplesMs.length,
      samplesMs: probe.samplesMs,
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

async function measureLatencySnapshot(adapter, dependencies, phase, sampleCount = LATENCY_SAMPLE_COUNT) {
  const latencySamples = [];
  let latencyError = null;
  for (let index = 0; index < sampleCount; index += 1) {
    const request = adapter.makePingRequest(phase, index);
    const sample = await measureHttpTransfer(request.url, request.init, LATENCY_TIMEOUT_MS, dependencies);
    if (sample.ok && Number.isFinite(sample.ms)) latencySamples.push(sample.ms);
    else latencyError = sample.error || latencyError;
  }
  const latencyMs = median(latencySamples);
  return {
    ok: latencyMs !== null,
    ms: latencyMs,
    bytes: latencySamples.length,
    samplesMs: latencySamples,
    error: latencyMs == null ? (latencyError || 'NETWORK_ERROR') : null,
  };
}

async function measureCloudflareLatency(adapter, dependencies) {
  const warmupRequest = adapter.makePingRequest('warmup', 0);
  const warmup = await measureHttpTransfer(warmupRequest.url, warmupRequest.init, LATENCY_TIMEOUT_MS, dependencies);
  const latency = await measureLatencySnapshot(adapter, dependencies, 'latency');
  if (!latency.ok) latency.error = latency.error || warmup.error || 'NETWORK_ERROR';
  return latency;
}

async function measureLatencyUnderLoad(adapter, dependencies, phase) {
  const request = adapter.makePingRequest(phase, 0);
  const sample = await measureHttpTransfer(request.url, request.init, LATENCY_TIMEOUT_MS, dependencies);
  return {
    ok: sample.ok && Number.isFinite(sample.ms),
    ms: sample.ok && Number.isFinite(sample.ms) ? sample.ms : null,
    samplesMs: sample.ok && Number.isFinite(sample.ms) ? [sample.ms] : [],
    error: sample.ok ? null : sample.error,
  };
}

async function runSpeedTestForAdapter(adapter, dependencies = {}) {
  const ipFamily = normalizeSpeedTestIpFamily(dependencies.ipFamily);
  const streamCount = normalizeSpeedTestStreamCount(dependencies.streamCount);
  const dataBudget = planSpeedTestDataBudget(dependencies.maxDataMb, streamCount);
  const { maxDataMb, dataLimitBytes: maxDataBytes, downloadBudget, uploadBudget } = dataBudget;
  const fetchImpl = dependencies.fetchImpl || getSpeedTestFetch(ipFamily);
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const onProgress = typeof dependencies.onProgress === 'function' ? dependencies.onProgress : null;
  const emitProgress = (event) => {
    try { onProgress?.(event); } catch { /* Progress reporting must not affect the test result. */ }
  };
  const runtimeDependencies = { fetchImpl, nowNs };
  const icmpPingPromise = measureIcmpPing(adapter.serverHost, dependencies.pingImpl);
  emitProgress({ phase: 'latency', serverId: adapter.serverId });
  const latency = adapter.preflightLatency || await measureCloudflareLatency(adapter, runtimeDependencies);
  const latencyMs = latency.ms;

  emitProgress({ phase: 'calibration', direction: 'download', serverId: adapter.serverId });
  const downloadCalibrationRequest = adapter.makeDownloadRequest(CALIBRATION_BYTES, 'download-calibration', 0);
  const downloadCalibration = await measureHttpTransfer(
    downloadCalibrationRequest.url,
    downloadCalibrationRequest.init,
    CALIBRATION_TIMEOUT_MS,
    runtimeDependencies,
  );
  emitProgress({ phase: 'calibration', direction: 'upload', serverId: adapter.serverId });
  const uploadCalibrationRequest = adapter.makeUploadRequest(makeRandomBytes(CALIBRATION_BYTES), 'upload-calibration', 0);
  const uploadCalibration = await measureHttpTransfer(
    uploadCalibrationRequest.url,
    uploadCalibrationRequest.init,
    CALIBRATION_TIMEOUT_MS,
    runtimeDependencies,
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
    streamCount,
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
      ? (adapter.serverSelection || 'lowest-measured-http-latency')
      : 'cloudflare-anycast-fallback',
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
      totalDataBytes: downloadCalibration.bytes + uploadCalibration.bytes,
      calibration,
      latency,
      download: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: streamCount, completedStreams: 0 },
      upload: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: streamCount, completedStreams: 0 },
      calibrationFailed: true,
    };
  }

  const downloadSize = chooseTransferSize(
    calibration.downloadMbps,
    streamCount,
    DOWNLOAD_TARGET_MS,
    MIN_DOWNLOAD_BYTES,
    downloadBudget,
  );
  const uploadSize = chooseTransferSize(
    calibration.uploadMbps,
    streamCount,
    UPLOAD_TARGET_MS,
    MIN_UPLOAD_BYTES,
    uploadBudget,
  );
  const downloadPlan = adapter.usesMiBChunks
    ? planChunkedDownload(downloadSize.totalBytes, streamCount)
    : { ...downloadSize, streams: streamCount };
  const uploadPlan = { ...uploadSize, streams: streamCount };
  const downloadTimeoutMs = getBatchTimeoutMs(downloadPlan.totalBytes, calibration.downloadMbps, latencyMs);
  const uploadTimeoutMs = getBatchTimeoutMs(uploadPlan.totalBytes, calibration.uploadMbps, latencyMs);
  const downloadRequests = Array.from({ length: downloadPlan.streams }, (_, index) => adapter.makeDownloadRequest(
    downloadPlan.bytesPerStream,
    'download',
    index,
  ));
  emitProgress({
    phase: 'download',
    direction: 'download',
    elapsedMs: 0,
    currentMbps: 0,
    averageMbps: 0,
    bytes: 0,
    streams: downloadPlan.streams,
    completedStreams: 0,
  });
  const [download, downloadLoadLatency] = await Promise.all([
    measureHttpBatch(downloadRequests, downloadTimeoutMs, {
      ...runtimeDependencies,
      direction: 'download',
      onProgress: onProgress ? (progress) => emitProgress({ phase: 'download', ...progress }) : undefined,
    }),
    measureLatencyUnderLoad(adapter, runtimeDependencies, 'download-load-latency'),
  ]);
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
  emitProgress({
    phase: 'upload',
    direction: 'upload',
    elapsedMs: 0,
    currentMbps: 0,
    averageMbps: 0,
    bytes: 0,
    streams: uploadPlan.streams,
    completedStreams: 0,
  });
  const [upload, uploadLoadLatency] = await Promise.all([
    measureHttpBatch(uploadRequests, uploadTimeoutMs, {
      ...runtimeDependencies,
      direction: 'upload',
      onProgress: onProgress ? (progress) => emitProgress({ phase: 'upload', ...progress }) : undefined,
    }),
    measureLatencyUnderLoad(adapter, runtimeDependencies, 'upload-load-latency'),
  ]);
  const afterLoadLatency = await measureLatencySnapshot(adapter, runtimeDependencies, 'after-load-latency');

  const result = {
    ...metadata,
    icmpPing: await icmpPingPromise,
    latencyMs,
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
    totalDataBytes: downloadCalibration.bytes + uploadCalibration.bytes + download.bytes + upload.bytes,
    download: { ...download, targetBytes: downloadPlan.totalBytes, timeoutMs: downloadTimeoutMs },
    upload: { ...upload, targetBytes: uploadPlan.totalBytes, timeoutMs: uploadTimeoutMs },
    note: adapter.kind === 'librespeed'
      ? (adapter.serverSelection === 'manual'
        ? 'The test used the public LibreSpeed server selected manually. ICMP ping is measured separately when available and may be blocked. Download and upload are calibrated separately. Test traffic and a random upload payload go to the selected server operator. HTTP latency is not ICMP ping; results can be limited by the network route or server load and do not represent a guaranteed line maximum.'
        : 'The automatically selected server had the lowest median HTTP response time among reachable servers in the bundled LibreSpeed list. ICMP ping is measured separately when available and may be blocked. Download and upload are calibrated separately. Test traffic and a random upload payload go to the selected server operator. HTTP latency is not ICMP ping; results can be limited by the network route or server load and do not represent a guaranteed line maximum.')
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
  const cpuStartedAt = process.cpuUsage();
  const wallStartedAt = process.hrtime.bigint();
  const withCpuUsage = (result) => {
    const wallMs = Math.max(1, Number(process.hrtime.bigint() - wallStartedAt) / 1_000_000);
    const cpu = process.cpuUsage(cpuStartedAt);
    const cpuPercent = ((cpu.user + cpu.system) / 1000 / wallMs) * 100;
    return { ...result, serverCpuPercent: Number.isFinite(cpuPercent) ? Math.max(0, Math.min(100, cpuPercent)) : null };
  };
  const fetchImpl = dependencies.fetchImpl || getSpeedTestFetch(ipFamily);
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const onProgress = typeof dependencies.onProgress === 'function' ? dependencies.onProgress : null;
  const emitProgress = (event) => {
    try { onProgress?.(event); } catch { /* Progress reporting must not affect server selection. */ }
  };
  const host = dependencies.host || SPEED_TEST_HOST;
  const servers = Array.isArray(dependencies.servers) ? dependencies.servers : DEFAULT_SPEED_TEST_SERVERS;
  const location = normalizeSpeedTestLocation(dependencies.location);
  const selectedServerId = normalizeSelectedSpeedServerId(dependencies.selectedServerId, servers);
  const useCommunityServers = !dependencies.host && dependencies.useCommunityServers !== false;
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
    });
  };
  const runtimeDependencies = {
    fetchImpl,
    nowNs,
    ipFamily,
    streamCount,
    maxDataMb,
    randomBytes: makeRandomBytes,
    probeServerImpl: dependencies.probeServerImpl,
    pingImpl: dependencies.pingImpl,
    onProgress: onProgress ? emitProgress : undefined,
  };
  emitProgress({
    phase: 'selection',
    checkedServers: 0,
    totalServers: selectedServerId ? 1 : (useCommunityServers ? servers.length : null),
    availableServers: 0,
  });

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
    const result = await runSpeedTestForAdapter(adapter, runtimeDependencies);
    if (result.calibrationFailed) {
      const error = new Error('Узел отвечает на проверку, но не прошёл калибровку загрузки и отдачи. Обновите список или выберите другой узел.');
      error.status = 503;
      error.code = 'SPEED_TEST_SERVER_CALIBRATION_FAILED';
      throw error;
    }
    return withCpuUsage(result);
  }

  if (useCommunityServers) {
    const nearestServers = await selectNearestSpeedTestServers(servers, {
      ...runtimeDependencies,
      location,
      onProbe: reportServerProbe,
    });
    for (const nearestServer of nearestServers.slice(0, 3)) {
      try {
        const adapter = buildLibreSpeedAdapter(nearestServer, makeCacheToken(makeRandomBytes), 'automatic');
        const communityResult = await runSpeedTestForAdapter(adapter, runtimeDependencies);
        if (!communityResult.calibrationFailed) return withCpuUsage(communityResult);
      } catch {
        // Try the next reachable server with the next-best measured HTTP response.
      }
    }
  }

  emitProgress({ phase: 'fallback', serverId: 'cloudflare-anycast' });
  const fallbackAdapter = buildCloudflareAdapter(host, makeCacheToken(makeRandomBytes));
  return withCpuUsage(await runSpeedTestForAdapter(fallbackAdapter, runtimeDependencies));
}

module.exports = {
  CALIBRATION_BYTES,
  DEFAULT_SPEED_TEST_SERVERS,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  LIBRESPEED_CHUNK_BYTES,
  MAX_DOWNLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  SERVER_PING_SAMPLE_COUNT,
  UPLOAD_STREAMS,
  buildServerUrl,
  calculateDistanceKm,
  chooseTransferSize,
  estimateTransferMbps,
  getAvailableSpeedTestServers,
  getBatchTimeoutMs,
  getSpeedTestFetch,
  getSpeedTestServerCatalog,
  measureHttpBatch,
  measureHttpPing,
  measureHttpTransfer,
  normalizeSelectedSpeedServerId,
  normalizeSpeedTestDataLimitMb,
  normalizeSpeedTestIpFamily,
  normalizeSpeedTestLocation,
  normalizeSpeedTestStreamCount,
  planChunkedDownload,
  planSpeedTestDataBudget,
  probeSpeedTestServer,
  runInternetSpeedTest,
  runSpeedTestForAdapter,
  selectNearestSpeedTestServers,
  validateSpeedTestServer,
};
