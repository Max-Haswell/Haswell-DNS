'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DOWNLOAD_BYTES_PER_STREAM,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  UPLOAD_BYTES_PER_STREAM,
  UPLOAD_STREAMS,
  measureHttpBatch,
  measureHttpTransfer,
  runInternetSpeedTest,
} = require('../lib/speed-test');

function fakeResponse({ status = 200, byteLength = 0 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () => ({ byteLength }),
  };
}

test('measureHttpTransfer reports bytes and decimal megabits per second', async () => {
  const times = [0n, 1_000_000_000n];
  const result = await measureHttpTransfer('https://speed.test/down', {}, 1000, {
    fetchImpl: async () => fakeResponse({ byteLength: 1_000_000 }),
    nowNs: () => times.shift(),
  });

  assert.equal(result.ok, true);
  assert.equal(result.ms, 1000);
  assert.equal(result.bytes, 1_000_000);
  assert.equal(result.responseBytes, 1_000_000);
  assert.equal(result.mbps, 8);
  assert.equal(result.error, null);
});

test('measureHttpBatch totals successful parallel streams and marks partial failures', async () => {
  let now = 0n;
  let requestIndex = 0;
  const result = await measureHttpBatch([
    { url: 'https://speed.test/one', init: { method: 'GET' } },
    { url: 'https://speed.test/two', init: { method: 'GET' } },
  ], 1000, {
    nowNs: () => { now += 1_000_000n; return now; },
    fetchImpl: async () => {
      requestIndex += 1;
      return requestIndex === 1 ? fakeResponse({ byteLength: 1_000_000 }) : fakeResponse({ status: 503 });
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.streams, 2);
  assert.equal(result.completedStreams, 1);
  assert.equal(result.bytes, 1_000_000);
  assert.equal(result.responseBytes, 1_000_000);
  assert.equal(result.error, 'PARTIAL_TRANSFER');
  assert.ok(Number.isFinite(result.mbps) && result.mbps > 0);
});

test('runInternetSpeedTest warms the connection, takes a median, and measures parallel transfers', async () => {
  let clock = 0n;
  let latencyIndex = 0;
  let downloadBatchStart = null;
  let uploadBatchStart = null;
  let activeDownloads = 0;
  let activeUploads = 0;
  let maxConcurrentDownloads = 0;
  let maxConcurrentUploads = 0;
  const latencyDurationsMs = [20, 80, 40];
  const calls = [];
  const randomByteSizes = [];

  const result = await runInternetSpeedTest({
    host: 'https://speed.test',
    nowNs: () => clock,
    randomBytes: (size) => {
      randomByteSizes.push(size);
      return Buffer.alloc(size);
    },
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      calls.push({ url, method: init.method, bodyBytes: Buffer.isBuffer(init.body) ? init.body.length : 0 });
      const phase = parsed.searchParams.get('t') || '';

      if (phase.includes('-warmup-')) {
        await Promise.resolve();
        clock += 2_000_000n;
        return fakeResponse({ byteLength: 1 });
      }
      if (phase.includes('-latency-')) {
        await Promise.resolve();
        clock += BigInt(latencyDurationsMs[latencyIndex++]) * 1_000_000n;
        return fakeResponse({ byteLength: 1 });
      }
      if (parsed.pathname === '/__down') {
        const bytes = Number(parsed.searchParams.get('bytes'));
        if (bytes === 1) return fakeResponse({ byteLength: 1 });
        if (downloadBatchStart === null) downloadBatchStart = clock;
        activeDownloads += 1;
        maxConcurrentDownloads = Math.max(maxConcurrentDownloads, activeDownloads);
        await Promise.resolve();
        activeDownloads -= 1;
        clock = downloadBatchStart + 1_000_000_000n;
        return fakeResponse({ byteLength: bytes });
      }
      if (parsed.pathname === '/__up') {
        if (uploadBatchStart === null) uploadBatchStart = clock;
        activeUploads += 1;
        maxConcurrentUploads = Math.max(maxConcurrentUploads, activeUploads);
        await Promise.resolve();
        activeUploads -= 1;
        clock = uploadBatchStart + 1_000_000_000n;
        return fakeResponse();
      }
      throw new Error(`Unexpected speed-test URL: ${url}`);
    },
  });

  assert.equal(LATENCY_SAMPLE_COUNT, 3);
  assert.equal(result.latencyMs, 40);
  assert.deepEqual(result.latency.samplesMs, [20, 80, 40]);
  assert.equal(result.downloadBytes, DOWNLOAD_STREAMS * DOWNLOAD_BYTES_PER_STREAM);
  assert.equal(result.uploadBytes, UPLOAD_STREAMS * UPLOAD_BYTES_PER_STREAM);
  assert.equal(result.download.completedStreams, DOWNLOAD_STREAMS);
  assert.equal(result.upload.completedStreams, UPLOAD_STREAMS);
  assert.equal(result.download.mbps, 320);
  assert.equal(result.upload.mbps, 96);
  assert.equal(maxConcurrentDownloads, DOWNLOAD_STREAMS);
  assert.equal(maxConcurrentUploads, UPLOAD_STREAMS);
  assert.equal(calls.length, 1 + LATENCY_SAMPLE_COUNT + DOWNLOAD_STREAMS + UPLOAD_STREAMS);
  assert.equal(calls.filter((call) => call.url.includes('-warmup-')).length, 1);
  assert.deepEqual(randomByteSizes, [5, ...Array(UPLOAD_STREAMS).fill(UPLOAD_BYTES_PER_STREAM)]);
  assert.match(result.note, /not ICMP ping/i);
  assert.match(result.note, /not directly comparable/i);
});
