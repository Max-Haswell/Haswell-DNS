'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  CALIBRATION_BYTES,
  DOWNLOAD_STREAMS,
  LATENCY_SAMPLE_COUNT,
  MAX_DOWNLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  UPLOAD_STREAMS,
  chooseTransferSize,
  estimateTransferMbps,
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

test('throughput calibration removes the HTTP baseline before estimating link speed', () => {
  assert.ok(Math.abs(estimateTransferMbps({ ok: true, bytes: 1_000_000, ms: 66.666667 }, 40) - 300) < 0.01);
  assert.equal(estimateTransferMbps({ ok: false, bytes: 0, ms: null }, 40), null);
});

test('transfer payloads adapt to the measured rate and stay under per-direction caps', () => {
  const fastDownload = chooseTransferSize(300, DOWNLOAD_STREAMS, 3500, 1_000_000, MAX_DOWNLOAD_BYTES);
  const cappedUpload = chooseTransferSize(1000, UPLOAD_STREAMS, 3000, 1_000_000, MAX_UPLOAD_BYTES);
  const unknownLink = chooseTransferSize(null, DOWNLOAD_STREAMS, 3500, 1_000_000, MAX_DOWNLOAD_BYTES);

  assert.equal(fastDownload.totalBytes, 131_250_000);
  assert.equal(fastDownload.bytesPerStream * DOWNLOAD_STREAMS, fastDownload.totalBytes);
  assert.equal(cappedUpload.totalBytes, MAX_UPLOAD_BYTES);
  assert.equal(unknownLink.totalBytes, 1_000_000);
});

test('runInternetSpeedTest calibrates both directions and uses longer parallel transfer samples', async () => {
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
      const phase = parsed.searchParams.get('t') || '';
      calls.push({ url, method: init.method, phase, bodyBytes: Buffer.isBuffer(init.body) ? init.body.length : 0 });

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
      if (phase.includes('-download-calibration')) {
        assert.equal(Number(parsed.searchParams.get('bytes')), CALIBRATION_BYTES);
        clock += 66_666_667n;
        return fakeResponse({ byteLength: CALIBRATION_BYTES });
      }
      if (phase.includes('-upload-calibration')) {
        assert.equal(init.body.length, CALIBRATION_BYTES);
        clock += 66_666_667n;
        return fakeResponse();
      }
      if (parsed.pathname === '/__down') {
        const bytes = Number(parsed.searchParams.get('bytes'));
        if (downloadBatchStart === null) downloadBatchStart = clock;
        activeDownloads += 1;
        maxConcurrentDownloads = Math.max(maxConcurrentDownloads, activeDownloads);
        await Promise.resolve();
        activeDownloads -= 1;
        clock = downloadBatchStart + 3_500_000_000n;
        return fakeResponse({ byteLength: bytes });
      }
      if (parsed.pathname === '/__up') {
        if (uploadBatchStart === null) uploadBatchStart = clock;
        activeUploads += 1;
        maxConcurrentUploads = Math.max(maxConcurrentUploads, activeUploads);
        await Promise.resolve();
        activeUploads -= 1;
        clock = uploadBatchStart + 3_500_000_000n;
        return fakeResponse();
      }
      throw new Error(`Unexpected speed-test URL: ${url}`);
    },
  });

  assert.equal(LATENCY_SAMPLE_COUNT, 3);
  assert.equal(result.latencyMs, 40);
  assert.deepEqual(result.latency.samplesMs, [20, 80, 40]);
  assert.ok(Math.abs(result.calibration.downloadMbps - 300) < 0.01);
  assert.ok(Math.abs(result.calibration.uploadMbps - 300) < 0.01);
  assert.equal(result.downloadBytes, 131_250_000);
  assert.equal(result.uploadBytes, 131_250_000);
  assert.equal(result.download.completedStreams, DOWNLOAD_STREAMS);
  assert.equal(result.upload.completedStreams, UPLOAD_STREAMS);
  assert.equal(result.download.mbps, 300);
  assert.equal(result.upload.mbps, 300);
  assert.equal(result.download.targetBytes, result.downloadBytes);
  assert.equal(result.upload.targetBytes, result.uploadBytes);
  assert.equal(maxConcurrentDownloads, DOWNLOAD_STREAMS);
  assert.equal(maxConcurrentUploads, UPLOAD_STREAMS);
  assert.equal(calls.length, 1 + LATENCY_SAMPLE_COUNT + 2 + DOWNLOAD_STREAMS + UPLOAD_STREAMS);
  assert.equal(calls.filter((call) => call.phase.includes('-warmup-')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-download-calibration')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-upload-calibration')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-download-') && !call.phase.includes('calibration')).length, DOWNLOAD_STREAMS);
  assert.equal(calls.filter((call) => call.phase.includes('-upload-') && !call.phase.includes('calibration')).length, UPLOAD_STREAMS);
  assert.deepEqual(randomByteSizes, [5, CALIBRATION_BYTES, ...Array(UPLOAD_STREAMS).fill(32_812_500)]);
  assert.match(result.note, /not ICMP ping/i);
  assert.match(result.note, /calibrated separately/i);
});
