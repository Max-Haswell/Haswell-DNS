'use strict';

const { randomBytes } = require('node:crypto');
const { median } = require('./statistics');

const SPEED_TEST_HOST = 'https://speed.cloudflare.com';
const LATENCY_SAMPLE_COUNT = 3;
const CALIBRATION_BYTES = 1_000_000;
const DOWNLOAD_STREAMS = 4;
const UPLOAD_STREAMS = 4;
const DOWNLOAD_TARGET_MS = 3_500;
const UPLOAD_TARGET_MS = 3_500;
const MIN_DOWNLOAD_BYTES = 1_000_000;
const MAX_DOWNLOAD_BYTES = 200_000_000;
const MIN_UPLOAD_BYTES = 1_000_000;
const MAX_UPLOAD_BYTES = 160_000_000;
const CALIBRATION_TIMEOUT_MS = 12_000;
const TRANSFER_TIMEOUT_MS = 25_000;
const LATENCY_TIMEOUT_MS = 6_000;

function defaultNowNs() {
  return process.hrtime.bigint();
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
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
    error: !ok ? (results.find((result) => result.error)?.error || 'NETWORK_ERROR') : (successful.length === results.length ? null : 'PARTIAL_TRANSFER'),
  };
}

function estimateTransferMbps(sample, baselineLatencyMs) {
  if (!sample?.ok || !Number.isFinite(sample.ms) || sample.ms <= 0 || sample.bytes <= 0) return null;
  const measuredTransferMs = Number.isFinite(baselineLatencyMs)
    ? sample.ms - Math.max(0, baselineLatencyMs)
    : sample.ms;
  // A short request can be dominated by jitter in request/response overhead.
  // Fall back to its full duration instead of dividing by a near-zero value.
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

function getBatchTimeoutMs(totalBytes, mbps, latencyMs) {
  if (!Number.isFinite(mbps) || mbps <= 0) return TRANSFER_TIMEOUT_MS;
  const expectedMs = (totalBytes * 8) / mbps / 1000;
  const allowance = expectedMs * 2 + (Number.isFinite(latencyMs) ? Math.max(0, latencyMs) * 2 : 0) + 5_000;
  return Math.round(clamp(allowance, TRANSFER_TIMEOUT_MS, 45_000));
}

async function runInternetSpeedTest(dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const host = dependencies.host || SPEED_TEST_HOST;
  const cacheBust = `${Date.now()}-${makeRandomBytes(5).toString('hex')}`;
  const commonHeaders = { 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity' };
  const latencyUrl = (index, phase) => `${host}/__down?bytes=1&t=${cacheBust}-${phase}-${index}`;
  const latencyInit = { method: 'GET', headers: commonHeaders };

  // Warm up DNS/TLS and the connection before recording HTTP response time.
  const warmup = await measureHttpTransfer(latencyUrl(0, 'warmup'), latencyInit, LATENCY_TIMEOUT_MS, { fetchImpl, nowNs });
  const latencySamples = [];
  let latencyError = warmup.error;
  for (let index = 0; index < LATENCY_SAMPLE_COUNT; index += 1) {
    const sample = await measureHttpTransfer(latencyUrl(index, 'latency'), latencyInit, LATENCY_TIMEOUT_MS, { fetchImpl, nowNs });
    if (sample.ok && Number.isFinite(sample.ms)) latencySamples.push(sample.ms);
    else latencyError = sample.error || latencyError;
  }
  const latencyMs = median(latencySamples);
  const latency = {
    ok: latencySamples.length > 0,
    ms: latencyMs,
    bytes: latencySamples.length,
    samplesMs: latencySamples,
    error: latencyMs == null ? (latencyError || 'NETWORK_ERROR') : null,
  };

  // Calibrate each direction independently. Removing the small-request HTTP
  // baseline prevents RTT from dominating the throughput estimate.
  const downloadCalibration = await measureHttpTransfer(
    `${host}/__down?bytes=${CALIBRATION_BYTES}&t=${cacheBust}-download-calibration`,
    { method: 'GET', headers: commonHeaders },
    CALIBRATION_TIMEOUT_MS,
    { fetchImpl, nowNs },
  );
  const uploadCalibration = await measureHttpTransfer(
    `${host}/__up?t=${cacheBust}-upload-calibration`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-cache' },
      body: makeRandomBytes(CALIBRATION_BYTES),
    },
    CALIBRATION_TIMEOUT_MS,
    { fetchImpl, nowNs },
  );
  const calibration = {
    downloadMbps: estimateTransferMbps(downloadCalibration, latencyMs),
    uploadMbps: estimateTransferMbps(uploadCalibration, latencyMs),
    downloadBytes: downloadCalibration.bytes,
    uploadBytes: uploadCalibration.bytes,
    downloadError: downloadCalibration.error,
    uploadError: uploadCalibration.error,
  };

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
  const downloadTimeoutMs = getBatchTimeoutMs(downloadSize.totalBytes, calibration.downloadMbps, latencyMs);
  const uploadTimeoutMs = getBatchTimeoutMs(uploadSize.totalBytes, calibration.uploadMbps, latencyMs);
  const downloadRequests = Array.from({ length: DOWNLOAD_STREAMS }, (_, index) => ({
    url: `${host}/__down?bytes=${downloadSize.bytesPerStream}&t=${cacheBust}-download-${index}`,
    init: { method: 'GET', headers: commonHeaders },
  }));
  const download = await measureHttpBatch(downloadRequests, downloadTimeoutMs, { fetchImpl, nowNs });
  const uploadRequests = Array.from({ length: UPLOAD_STREAMS }, (_, index) => ({
    url: `${host}/__up?t=${cacheBust}-upload-${index}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-cache' },
      body: makeRandomBytes(uploadSize.bytesPerStream),
    },
  }));
  const upload = await measureHttpBatch(uploadRequests, uploadTimeoutMs, { fetchImpl, nowNs });

  return {
    checkedAt: new Date().toISOString(),
    provider: 'Cloudflare speed test',
    latencyMs,
    downloadMbps: download.mbps,
    uploadMbps: upload.mbps,
    downloadBytes: download.bytes,
    uploadBytes: upload.bytes,
    calibration,
    latency,
    download: { ...download, targetBytes: downloadSize.totalBytes, timeoutMs: downloadTimeoutMs },
    upload: { ...upload, targetBytes: uploadSize.totalBytes, timeoutMs: uploadTimeoutMs },
    note: 'HTTP latency is the median of three small requests after connection warm-up, not ICMP ping. Download and upload are calibrated separately, then measured with parallel streams for several seconds when the link is fast; payloads are capped at 200 MB down and 160 MB up. Results still depend on the Cloudflare endpoint and route.',
  };
}

module.exports = {
  CALIBRATION_BYTES,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  MAX_DOWNLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  UPLOAD_STREAMS,
  chooseTransferSize,
  estimateTransferMbps,
  getBatchTimeoutMs,
  measureHttpBatch,
  measureHttpTransfer,
  runInternetSpeedTest,
};
