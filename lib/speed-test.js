'use strict';

const { randomBytes } = require('node:crypto');
const { median } = require('./statistics');
// Curated from LibreSpeed's public server list; each endpoint is health-checked at runtime.
const DEFAULT_SPEED_TEST_SERVERS = require('./speed-test-servers.json');

const SPEED_TEST_HOST = 'https://speed.cloudflare.com';
const LATENCY_SAMPLE_COUNT = 3;
const SERVER_PING_SAMPLE_COUNT = 3;
const SERVER_SELECTION_CONCURRENCY = 8;
const SERVER_PING_TIMEOUT_MS = 2_000;
const CALIBRATION_BYTES = 1_000_000;
const DOWNLOAD_STREAMS = 4;
const UPLOAD_STREAMS = 4;
const DOWNLOAD_TARGET_MS = 3_500;
const UPLOAD_TARGET_MS = 3_500;
const MIN_DOWNLOAD_BYTES = 1_000_000;
const MAX_DOWNLOAD_BYTES = 200_000_000;
const MIN_UPLOAD_BYTES = 1_000_000;
const MAX_UPLOAD_BYTES = 160_000_000;
const LIBRESPEED_CHUNK_BYTES = 1_048_576;
const CALIBRATION_TIMEOUT_MS = 12_000;
const TRANSFER_TIMEOUT_MS = 25_000;
const LATENCY_TIMEOUT_MS = 6_000;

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
    const responseBody = await response.arrayBuffer();
    const responseBytes = responseBody.byteLength;
    const isUpload = String(init.method || 'GET').toUpperCase() === 'POST';
    const bytes = isUpload && Buffer.isBuffer(init.body) ? init.body.length : responseBytes;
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
  const startedAt = nowNs();
  const results = await Promise.all(requests.map(({ url, init }) => measureHttpTransfer(url, init, timeoutMs, dependencies)));
  const elapsedMs = Number(nowNs() - startedAt) / 1_000_000;
  const successful = results.filter((result) => result.ok);
  const bytes = successful.reduce((total, result) => total + result.bytes, 0);
  const responseBytes = successful.reduce((total, result) => total + result.responseBytes, 0);
  const ok = successful.length > 0;
  return {
    ok,
    ms: elapsedMs,
    bytes,
    responseBytes,
    mbps: ok && bytes > 0 && elapsedMs > 0 ? (bytes * 8) / elapsedMs / 1000 : null,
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

async function selectNearestSpeedTestServers(servers = DEFAULT_SPEED_TEST_SERVERS, dependencies = {}) {
  const probe = dependencies.probeServerImpl || probeSpeedTestServer;
  const results = await mapLimit(servers, SERVER_SELECTION_CONCURRENCY, (server) => probe(server, dependencies));
  return results
    .filter((result) => result?.ok && Number.isFinite(result.pingMs) && result.pingMs >= 0)
    .sort((a, b) => a.pingMs - b.pingMs || String(a.server?.name || '').localeCompare(String(b.server?.name || '')));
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

function buildLibreSpeedAdapter(probe, cacheToken) {
  const server = validateSpeedTestServer(probe.server);
  return {
    kind: 'librespeed',
    provider: 'LibreSpeed-compatible public server',
    serverId: String(server.id || ''),
    serverName: String(server.name || 'Community speed-test server'),
    serverSponsor: String(server.sponsorName || 'Independent server operator'),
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

async function measureCloudflareLatency(adapter, dependencies) {
  const warmupRequest = adapter.makePingRequest('warmup', 0);
  const warmup = await measureHttpTransfer(warmupRequest.url, warmupRequest.init, LATENCY_TIMEOUT_MS, dependencies);
  const latencySamples = [];
  let latencyError = warmup.error;
  for (let index = 0; index < LATENCY_SAMPLE_COUNT; index += 1) {
    const request = adapter.makePingRequest('latency', index);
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

async function runSpeedTestForAdapter(adapter, dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const runtimeDependencies = { fetchImpl, nowNs };
  const icmpPingPromise = measureIcmpPing(adapter.serverHost, dependencies.pingImpl);
  const latency = adapter.preflightLatency || await measureCloudflareLatency(adapter, runtimeDependencies);
  const latencyMs = latency.ms;

  const downloadCalibrationRequest = adapter.makeDownloadRequest(CALIBRATION_BYTES, 'download-calibration', 0);
  const downloadCalibration = await measureHttpTransfer(
    downloadCalibrationRequest.url,
    downloadCalibrationRequest.init,
    CALIBRATION_TIMEOUT_MS,
    runtimeDependencies,
  );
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
    provider: adapter.provider,
    serverId: adapter.serverId,
    serverName: adapter.serverName,
    serverSponsor: adapter.serverSponsor,
    serverPingMs: Number.isFinite(adapter.serverPingMs) ? adapter.serverPingMs : latencyMs,
    serverSelection: adapter.kind === 'librespeed' ? 'lowest-measured-http-latency' : 'cloudflare-anycast-fallback',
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
      calibration,
      latency,
      download: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: DOWNLOAD_STREAMS, completedStreams: 0 },
      upload: { ok: false, error: 'CALIBRATION_FAILED', bytes: 0, streams: UPLOAD_STREAMS, completedStreams: 0 },
      calibrationFailed: true,
    };
  }

  const downloadSize = chooseTransferSize(
    calibration.downloadMbps,
    DOWNLOAD_STREAMS,
    DOWNLOAD_TARGET_MS,
    MIN_DOWNLOAD_BYTES,
    MAX_DOWNLOAD_BYTES,
  );
  const uploadSize = chooseTransferSize(
    calibration.uploadMbps,
    UPLOAD_STREAMS,
    UPLOAD_TARGET_MS,
    MIN_UPLOAD_BYTES,
    MAX_UPLOAD_BYTES,
  );
  const downloadPlan = adapter.usesMiBChunks
    ? planChunkedDownload(downloadSize.totalBytes)
    : { ...downloadSize, streams: DOWNLOAD_STREAMS };
  const uploadPlan = { ...uploadSize, streams: UPLOAD_STREAMS };
  const downloadTimeoutMs = getBatchTimeoutMs(downloadPlan.totalBytes, calibration.downloadMbps, latencyMs);
  const uploadTimeoutMs = getBatchTimeoutMs(uploadPlan.totalBytes, calibration.uploadMbps, latencyMs);
  const downloadRequests = Array.from({ length: downloadPlan.streams }, (_, index) => adapter.makeDownloadRequest(
    downloadPlan.bytesPerStream,
    'download',
    index,
  ));
  const download = await measureHttpBatch(downloadRequests, downloadTimeoutMs, runtimeDependencies);
  const uploadRequests = Array.from({ length: uploadPlan.streams }, (_, index) => adapter.makeUploadRequest(
    makeRandomBytes(uploadPlan.bytesPerStream),
    'upload',
    index,
  ));
  const upload = await measureHttpBatch(uploadRequests, uploadTimeoutMs, runtimeDependencies);

  return {
    ...metadata,
    icmpPing: await icmpPingPromise,
    latencyMs,
    downloadMbps: download.mbps,
    uploadMbps: upload.mbps,
    downloadBytes: download.bytes,
    uploadBytes: upload.bytes,
    calibration,
    latency,
    download: { ...download, targetBytes: downloadPlan.totalBytes, timeoutMs: downloadTimeoutMs },
    upload: { ...upload, targetBytes: uploadPlan.totalBytes, timeoutMs: uploadTimeoutMs },
    note: adapter.kind === 'librespeed'
      ? 'The reachable server with the lowest median HTTP response time was selected from the bundled LibreSpeed community list. ICMP ping is measured separately when available and may be blocked. Download and upload are calibrated separately. Test traffic and a random upload payload go to the selected server operator. HTTP latency is not ICMP ping; results depend on the route and the selected server. Cloudflare is used only when no listed server can be reached or calibrated.'
      : 'Download and upload are calibrated separately. Cloudflare was used as a fallback because no bundled LibreSpeed community server could be reached and calibrated. Its endpoint uses automatic network routing; ICMP ping is measured separately when available, HTTP latency is not ICMP ping, and results depend on the route.',
  };
}

async function runInternetSpeedTest(dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const host = dependencies.host || SPEED_TEST_HOST;
  const runtimeDependencies = {
    fetchImpl,
    nowNs,
    randomBytes: makeRandomBytes,
    probeServerImpl: dependencies.probeServerImpl,
    pingImpl: dependencies.pingImpl,
  };
  const useCommunityServers = !dependencies.host && dependencies.useCommunityServers !== false;

  if (useCommunityServers) {
    const servers = Array.isArray(dependencies.servers) ? dependencies.servers : DEFAULT_SPEED_TEST_SERVERS;
    const nearestServers = await selectNearestSpeedTestServers(servers, runtimeDependencies);
    for (const nearestServer of nearestServers.slice(0, 3)) {
      try {
        const adapter = buildLibreSpeedAdapter(nearestServer, makeCacheToken(makeRandomBytes));
        const communityResult = await runSpeedTestForAdapter(adapter, runtimeDependencies);
        if (!communityResult.calibrationFailed) return communityResult;
      } catch {
        // Try the next-lowest-latency public server before falling back to Cloudflare.
      }
    }
  }

  const fallbackAdapter = buildCloudflareAdapter(host, makeCacheToken(makeRandomBytes));
  return runSpeedTestForAdapter(fallbackAdapter, runtimeDependencies);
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
  chooseTransferSize,
  estimateTransferMbps,
  getBatchTimeoutMs,
  measureHttpBatch,
  measureHttpPing,
  measureHttpTransfer,
  planChunkedDownload,
  probeSpeedTestServer,
  runInternetSpeedTest,
  runSpeedTestForAdapter,
  selectNearestSpeedTestServers,
  validateSpeedTestServer,
};
