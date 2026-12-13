'use strict';

const { randomBytes } = require('node:crypto');
const { median } = require('./statistics');

const SPEED_TEST_HOST = 'https://speed.cloudflare.com';
const LATENCY_SAMPLE_COUNT = 3;
const DOWNLOAD_STREAMS = 4;
const DOWNLOAD_BYTES_PER_STREAM = 10_000_000;
const UPLOAD_STREAMS = 3;
const UPLOAD_BYTES_PER_STREAM = 4_000_000;
const TRANSFER_TIMEOUT_MS = 25_000;
const LATENCY_TIMEOUT_MS = 8_000;

function defaultNowNs() {
  return process.hrtime.bigint();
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

async function runInternetSpeedTest(dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || fetch;
  const nowNs = dependencies.nowNs || defaultNowNs;
  const makeRandomBytes = dependencies.randomBytes || randomBytes;
  const host = dependencies.host || SPEED_TEST_HOST;
  const cacheBust = `${Date.now()}-${makeRandomBytes(5).toString('hex')}`;
  const commonHeaders = { 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity' };

  const latencyUrl = (index, phase) => `${host}/__down?bytes=1&t=${cacheBust}-${phase}-${index}`;
  const latencyInit = { method: 'GET', headers: commonHeaders };
  // Establish DNS/TLS and a reusable keep-alive connection before recording latency.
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

  const downloadRequests = Array.from({ length: DOWNLOAD_STREAMS }, (_, index) => ({
    url: `${host}/__down?bytes=${DOWNLOAD_BYTES_PER_STREAM}&t=${cacheBust}-download-${index}`,
    init: { method: 'GET', headers: commonHeaders },
  }));
  const download = await measureHttpBatch(downloadRequests, TRANSFER_TIMEOUT_MS, { fetchImpl, nowNs });

  const uploadRequests = Array.from({ length: UPLOAD_STREAMS }, (_, index) => ({
    url: `${host}/__up?t=${cacheBust}-upload-${index}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-cache' },
      body: makeRandomBytes(UPLOAD_BYTES_PER_STREAM),
    },
  }));
  const upload = await measureHttpBatch(uploadRequests, TRANSFER_TIMEOUT_MS, { fetchImpl, nowNs });

  return {
    checkedAt: new Date().toISOString(),
    provider: 'Cloudflare speed test',
    latencyMs,
    downloadMbps: download.mbps,
    uploadMbps: upload.mbps,
    downloadBytes: download.bytes,
    uploadBytes: upload.bytes,
    latency,
    download,
    upload,
    note: 'HTTP response time is the median of three small requests after connection warm-up, not ICMP ping. Throughput uses four parallel 10 MB downloads and three parallel 4 MB uploads; results are specific to the Cloudflare endpoint and are not directly comparable with tests using other endpoints or methods.',
  };
}

module.exports = {
  DOWNLOAD_BYTES_PER_STREAM,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  UPLOAD_BYTES_PER_STREAM,
  UPLOAD_STREAMS,
  measureHttpBatch,
  measureHttpTransfer,
  runInternetSpeedTest,
};
