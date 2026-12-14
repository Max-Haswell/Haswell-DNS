'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const test = require('node:test');
const {
  AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES,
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
  getSpeedTestFetch,
  getSpeedTestLatencyStats,
  measureConnectionTimings,
  measureHttpBatch,
  measureHttpTransfer,
  normalizeCustomSpeedTestServer,
  normalizeSelectedSpeedServerId,
  normalizeSpeedTestDataLimitMb,
  normalizeSpeedTestIpFamily,
  normalizeSpeedTestLocation,
  normalizeSpeedTestStreamCount,
  planSpeedTestDataBudget,
  probeSpeedTestServer,
  runInternetSpeedTest,
  scoreAutomaticSpeedTestCandidate,
  selectAutomaticSpeedTestCandidates,
  selectNearestSpeedTestServers,
  summarizeSpeedSamples,
  validateSpeedTestServer,
} = require('../lib/speed-test');

function fakeResponse({ status = 200, byteLength = 0 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () => ({ byteLength }),
  };
}

test('measureHttpTransfer reports bytes and decimal megabits per second', async () => {
  const times = [0n, 125_000_000n, 1_000_000_000n];
  const result = await measureHttpTransfer('https://speed.test/down', {}, 1000, {
    fetchImpl: async () => fakeResponse({ byteLength: 1_000_000 }),
    nowNs: () => times.shift(),
  });

  assert.equal(result.ok, true);
  assert.equal(result.ms, 1000);
  assert.equal(result.ttfbMs, 125);
  assert.equal(result.bytes, 1_000_000);
  assert.equal(result.responseBytes, 1_000_000);
  assert.equal(result.mbps, 8);
  assert.equal(result.error, null);
});

test('connection timings separate DNS lookup, TCP connect, and TLS handshake stages', async () => {
  let now = 0n;
  let capturedOptions;
  const socket = new EventEmitter();
  socket.destroy = () => {};
  const resultPromise = measureConnectionTimings('speed.example.test', {
    ipFamily: 4,
    sourceAddress: '192.0.2.10',
    port: 8443,
    secure: true,
    nowNs: () => now,
    lookupImpl: async (host, options) => {
      assert.equal(host, 'speed.example.test');
      assert.equal(options.family, 4);
      now += 10_000_000n;
      return [{ address: '203.0.113.20', family: 4 }];
    },
    tlsConnectImpl: (options) => {
      capturedOptions = options;
      queueMicrotask(() => {
        now += 25_000_000n;
        socket.emit('connect');
        now += 15_000_000n;
        socket.emit('secureConnect');
      });
      return socket;
    },
  });
  const result = await resultPromise;

  assert.equal(result.dnsLookupMs, 10);
  assert.equal(result.tcpConnectMs, 25);
  assert.equal(result.tlsHandshakeMs, 15);
  assert.equal(result.errorCode, null);
  assert.equal(capturedOptions.host, '203.0.113.20');
  assert.equal(capturedOptions.servername, 'speed.example.test');
  assert.equal(capturedOptions.localAddress, '192.0.2.10');
  assert.equal(capturedOptions.port, 8443);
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

test('measureHttpBatch streams upload bodies and reports live download and upload rates', async () => {
  const uploadPayloadBytes = 4 * 16_384;
  let uploadContentLength = null;
  const server = http.createServer((req, res) => {
    if (req.method === 'GET') {
      let chunks = 0;
      const timer = setInterval(() => {
        chunks += 1;
        res.write(Buffer.alloc(16_384, 0x64));
        if (chunks === 6) {
          clearInterval(timer);
          res.end();
        }
      }, 60);
      res.on('close', () => clearInterval(timer));
      return;
    }
    uploadContentLength = req.headers['content-length'] || null;
    (async () => {
      for await (const chunk of req) {
        assert.equal(chunk.length > 0, true);
      }
      res.end('ok');
    })().catch(() => res.destroy());
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/transfer`;
  try {
    const downloadProgress = [];
    const download = await measureHttpBatch([{ url, init: { method: 'GET' } }], 5000, {
      direction: 'download',
      onProgress: (sample) => downloadProgress.push(sample),
    });
    assert.equal(download.ok, true);
    assert.equal(download.bytes, 6 * 16_384);
    assert.ok(download.timeSamples.length >= 2);
    assert.ok(download.timeSamples.every((sample) => typeof sample.timestamp === 'string' && Number.isFinite(sample.mbps)));
    assert.ok(Number.isFinite(download.percentiles.p50Mbps));
    assert.ok(downloadProgress.some((sample) => sample.bytes > 0 && sample.currentMbps > 0));

    const uploadProgress = [];
    const upload = await measureHttpBatch([{
      url,
      init: { method: 'POST' },
      bodyBytes: uploadPayloadBytes,
      bodyFactory: (onBytes) => Readable.from((async function* uploadChunks() {
        for (let index = 0; index < 4; index += 1) {
          const chunk = Buffer.alloc(16_384, index);
          onBytes(chunk.length);
          yield chunk;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      })()),
    }], 5000, {
      direction: 'upload',
      onProgress: (sample) => uploadProgress.push(sample),
    });
    assert.equal(upload.ok, true);
    assert.equal(uploadContentLength, String(uploadPayloadBytes));
    assert.equal(upload.bytes, uploadPayloadBytes);
    assert.equal(upload.completedStreams, 1);
    assert.ok(uploadProgress.some((sample) => sample.bytes > 0 && sample.currentMbps > 0));
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections?.();
    });
  }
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

test('speed samples report P10/P50/P90, confidence bounds, and low-rate drops', () => {
  const summary = summarizeSpeedSamples([1, 2, 3, 4, 5, 100]);

  assert.equal(summary.p10Mbps, 1.5);
  assert.equal(summary.p50Mbps, 3.5);
  assert.equal(summary.p90Mbps, 52.5);
  assert.equal(summary.dropCount, 1);
  assert.ok(Math.abs(summary.dropPercent - (100 / 6)) < 0.0001);
  assert.equal(summary.meanConfidenceInterval95.n, 6);
  assert.ok(summary.meanConfidenceInterval95.low >= 0);
  assert.ok(summary.meanConfidenceInterval95.high > summary.meanConfidenceInterval95.low);
});

test('speed-test options validate IP family, stream count, and total data budget', () => {
  assert.equal(normalizeSpeedTestIpFamily(undefined), 'auto');
  assert.equal(normalizeSpeedTestIpFamily('IPv4'), 4);
  assert.equal(normalizeSpeedTestIpFamily(6), 6);
  assert.throws(() => normalizeSpeedTestIpFamily(5), /INVALID_SPEED_TEST_IP_FAMILY/);
  assert.equal(normalizeSpeedTestStreamCount(1), 1);
  assert.equal(normalizeSpeedTestStreamCount('8'), 8);
  assert.throws(() => normalizeSpeedTestStreamCount(3), /INVALID_SPEED_TEST_STREAM_COUNT/);
  assert.equal(normalizeSpeedTestDataLimitMb(undefined), 360);
  assert.equal(normalizeSpeedTestDataLimitMb('25'), 25);
  assert.throws(() => normalizeSpeedTestDataLimitMb(26), /INVALID_SPEED_TEST_DATA_LIMIT/);

  for (const streams of [1, 4, 8]) {
    const plan = planSpeedTestDataBudget(25, streams);
    assert.equal(plan.dataLimitBytes, 25_000_000);
    assert.equal(plan.transferBudgetBytes, plan.dataLimitBytes - CALIBRATION_BYTES - LIBRESPEED_CHUNK_BYTES);
    assert.ok(plan.downloadBudget + plan.uploadBudget + CALIBRATION_BYTES + LIBRESPEED_CHUNK_BYTES <= plan.dataLimitBytes);
    assert.equal(plan.downloadBudget % streams, 0);
    assert.equal(plan.uploadBudget % streams, 0);
  }
  const automaticPlan = planSpeedTestDataBudget(25, 4, AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES);
  assert.equal(automaticPlan.selectionReserveBytes, AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES);
  assert.equal(automaticPlan.calibrationReserveBytes, CALIBRATION_BYTES + LIBRESPEED_CHUNK_BYTES + AUTOMATIC_SELECTION_CALIBRATION_RESERVE_BYTES);
  assert.ok(automaticPlan.downloadBudget + automaticPlan.uploadBudget + automaticPlan.calibrationReserveBytes <= automaticPlan.dataLimitBytes);

  const defaultPlan = planSpeedTestDataBudget(360, 4);
  assert.ok(defaultPlan.downloadBudget <= MAX_DOWNLOAD_BYTES);
  assert.ok(defaultPlan.uploadBudget <= MAX_UPLOAD_BYTES);
  assert.ok(defaultPlan.downloadBudget + defaultPlan.uploadBudget <= 358_000_000);
  assert.equal(typeof getSpeedTestFetch(4), 'function');
  assert.equal(typeof getSpeedTestFetch(6), 'function');
  assert.throws(() => getSpeedTestFetch(5), /INVALID_SPEED_TEST_IP_FAMILY/);
});

test('LibreSpeed chunk rounding never exceeds a small per-run traffic budget', async () => {
  let requests = 0;
  await assert.rejects(() => runInternetSpeedTest({
    customServerUrl: 'https://speed.example.test/',
    ipFamily: 4,
    maxDataMb: 25,
    budgetBytes: 5_000_000,
    speedMode: 'accurate',
    fetchImpl: async () => {
      requests += 1;
      return fakeResponse();
    },
    randomBytes: (size) => Buffer.alloc(size),
    nowNs: (() => { let now = 0n; return () => { now += 1_000_000n; return now; }; })(),
  }), /SPEED_TEST_BUDGET_TOO_SMALL/);

  assert.equal(requests, 8, 'only the seven-sample accuracy-mode availability probe runs before the transfer budget is rejected');
});

test('full-duplex mode overlaps download and upload and reports the shared load interval', async () => {
  let clock = 0n;
  let activeDownloads = 0;
  let activeUploads = 0;
  let overlapObserved = false;
  const result = await runInternetSpeedTest({
    host: 'https://speed.test',
    speedMode: 'quick',
    maxDataMb: 25,
    fullDuplex: true,
    nowNs: () => { const current = clock; clock += 1_000_000n; return current; },
    randomBytes: (size) => Buffer.alloc(size),
    pingImpl: async (_host, settings) => {
      const p95Ms = settings.attempts === 3 ? 14 : 10;
      return {
        tested: true, reachable: true, ms: 12, p50Ms: 12, p95Ms, minMs: 10, maxMs: 15,
        replies: settings.attempts, attempts: settings.attempts, lossPercent: 0,
      };
    },
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      const phase = parsed.searchParams.get('t') || '';
      const bytes = Number(parsed.searchParams.get('bytes')) || 1;
      const isTransfer = !phase.includes('calibration')
        && (bytes > 1 || String(init.method || 'GET').toUpperCase() === 'POST');
      const isDownload = parsed.pathname === '/__down' && isTransfer;
      const isUpload = parsed.pathname === '/__up' && isTransfer;
      if (isDownload) {
        activeDownloads += 1;
        if (activeUploads) overlapObserved = true;
      }
      if (isUpload) {
        activeUploads += 1;
        if (activeDownloads) overlapObserved = true;
      }
      if (isUpload && Buffer.isBuffer(init.body)) assert.ok(init.body.length > 0);
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (isDownload) activeDownloads -= 1;
      if (isUpload) activeUploads -= 1;
      if (String(init.method || 'GET').toUpperCase() === 'POST') return fakeResponse();
      return fakeResponse({ byteLength: bytes });
    },
  });

  assert.equal(overlapObserved, true);
  assert.equal(result.fullDuplex, true);
  assert.deepEqual(result.latency.underDownloadLoad.concurrentDirections, ['download', 'upload']);
  assert.deepEqual(result.latency.underUploadLoad.concurrentDirections, ['download', 'upload']);
  assert.ok(result.downloadBytes > 0);
  assert.ok(result.uploadBytes > 0);
  assert.ok(result.totalDataBytes <= result.dataLimitBytes);
  assert.equal(result.bufferbloat.downloadDeltaMs, 0);
  assert.equal(result.bufferbloat.uploadDeltaMs, 0);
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
      if (phase.includes('-load-latency-')) {
        await Promise.resolve();
        clock += 25_000_000n;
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
        clock = downloadBatchStart + 4_500_000_000n;
        return fakeResponse({ byteLength: bytes });
      }
      if (parsed.pathname === '/__up') {
        if (uploadBatchStart === null) uploadBatchStart = clock;
        activeUploads += 1;
        maxConcurrentUploads = Math.max(maxConcurrentUploads, activeUploads);
        await Promise.resolve();
        activeUploads -= 1;
        clock = uploadBatchStart + 4_500_000_000n;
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
  assert.equal(result.downloadBytes, 168_750_000);
  assert.equal(result.uploadBytes, 157_937_088);
  assert.equal(result.totalDataBytes, result.downloadBytes + result.uploadBytes
    + result.calibration.downloadBytes + result.calibration.uploadBytes
    + result.latency.bytesUsed + result.latency.underDownloadLoad.bytesUsed
    + result.latency.underUploadLoad.bytesUsed + result.latency.afterLoad.bytes);
  assert.ok(result.totalDataBytes <= result.dataLimitBytes);
  assert.equal(result.dataLimitBytes, 360_000_000);
  assert.equal(result.maxDataMb, 360);
  assert.ok(Number.isFinite(result.serverCpuPercent));
  assert.equal(result.download.completedStreams, DOWNLOAD_STREAMS);
  assert.equal(result.upload.completedStreams, UPLOAD_STREAMS);
  assert.ok(Math.abs(result.download.mbps - 300) < 5, `download rate ${result.download.mbps} Mbps over ${result.download.ms} ms`);
  assert.ok(Math.abs(result.upload.mbps - ((result.uploadBytes * 8) / result.upload.ms / 1000)) < 0.01);
  assert.equal(result.download.targetBytes, result.downloadBytes);
  assert.equal(result.upload.targetBytes, result.uploadBytes);
  assert.equal(maxConcurrentDownloads, DOWNLOAD_STREAMS);
  assert.equal(maxConcurrentUploads, UPLOAD_STREAMS);
  assert.equal(calls.length, 1 + LATENCY_SAMPLE_COUNT + 2 + DOWNLOAD_STREAMS + UPLOAD_STREAMS
    + (2 * LATENCY_SAMPLE_COUNT) + LATENCY_SAMPLE_COUNT);
  assert.ok(Number.isFinite(result.latency.underDownloadLoad.ms));
  assert.ok(Number.isFinite(result.latency.underUploadLoad.ms));
  assert.equal(result.latency.afterLoad.ms, 25);
  assert.equal(result.latency.afterLoad.samplesMs.length, LATENCY_SAMPLE_COUNT);
  assert.equal(calls.filter((call) => call.phase.includes('-warmup-')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-download-calibration')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-upload-calibration')).length, 1);
  assert.equal(calls.filter((call) => call.phase.includes('-download-') && !call.phase.includes('calibration') && !call.phase.includes('latency')).length, DOWNLOAD_STREAMS);
  assert.equal(calls.filter((call) => call.phase.includes('-upload-') && !call.phase.includes('calibration') && !call.phase.includes('latency')).length, UPLOAD_STREAMS);
  assert.deepEqual(randomByteSizes, [5, CALIBRATION_BYTES, ...Array(UPLOAD_STREAMS).fill(result.uploadBytes / UPLOAD_STREAMS)]);
  assert.match(result.note, /not ICMP ping/i);
  assert.match(result.note, /calibrated separately/i);
});

test('bundled LibreSpeed entries include the full public-server schema, including getIpURL', () => {
  assert.equal(DEFAULT_SPEED_TEST_SERVERS.length, 12);
  for (const server of DEFAULT_SPEED_TEST_SERVERS) {
    assert.doesNotThrow(() => validateSpeedTestServer(server), server.name);
    assert.equal(typeof server.getIpURL, 'string');
    assert.equal(typeof server.city, 'string');
    assert.equal(typeof server.cityRu, 'string');
    assert.equal(typeof server.country, 'string');
    assert.equal(typeof server.countryRu, 'string');
    assert.equal(typeof server.countryCode, 'string');
    assert.ok(Number.isFinite(server.latitude) && server.latitude >= -90 && server.latitude <= 90);
    assert.ok(Number.isFinite(server.longitude) && server.longitude >= -180 && server.longitude <= 180);
  }
});

test('buildServerUrl keeps endpoints HTTPS and inside the configured server path', () => {
  const server = { server: '//speed.test/backend' };
  assert.equal(
    buildServerUrl(server, 'empty.php', { cors: 'true' }),
    'https://speed.test/backend/empty.php?cors=true',
  );
  assert.throws(() => buildServerUrl(server, 'https://outside.test/ping.php'), /INVALID_SERVER_ENDPOINT/);
  assert.throws(() => buildServerUrl(server, '../outside.php'), /INVALID_SERVER_ENDPOINT/);
  assert.throws(() => buildServerUrl({ server: 'http://speed.test/' }, 'ping.php'), /INSECURE_SERVER_URL/);
});

test('custom speed-test URLs are HTTPS-only and get confined LibreSpeed endpoints', () => {
  const server = normalizeCustomSpeedTestServer('https://speed.example.test/measure/');

  assert.equal(server.server, 'https://speed.example.test/measure/');
  assert.equal(server.dlURL, 'backend/garbage.php');
  assert.equal(server.ulURL, 'backend/empty.php');
  assert.equal(server.pingURL, 'backend/empty.php');
  assert.equal(server.getIpURL, 'backend/getIP.php');
  assert.throws(() => normalizeCustomSpeedTestServer('http://speed.example.test/'), /CUSTOM_SPEED_TEST_SERVER_REQUIRES_HTTPS/);
  assert.throws(() => normalizeCustomSpeedTestServer('https://user:secret@speed.example.test/'), /CUSTOM_SPEED_TEST_SERVER_REQUIRES_HTTPS/);
});

test('probeSpeedTestServer measures median uncached HTTP latency and rejects incomplete definitions', async () => {
  let clock = 0n;
  const requests = [];
  const server = DEFAULT_SPEED_TEST_SERVERS[0];
  const result = await probeSpeedTestServer(server, {
    cacheToken: 'test-run',
    nowNs: () => { const current = clock; clock += 15_000_000n; return current; },
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return fakeResponse();
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.pingMs, 15);
  assert.equal(result.samplesMs.length, SERVER_PING_SAMPLE_COUNT);
  assert.equal(requests.length, SERVER_PING_SAMPLE_COUNT + 1);
  assert.ok(requests.every(({ url }) => new URL(url).searchParams.get('cors') === 'true'));
  assert.equal(new Set(requests.map(({ url }) => new URL(url).searchParams.get('dnspulse'))).size, requests.length);
  assert.equal(requests[0].init.method, 'GET');

  const partialSamples = await probeSpeedTestServer(server, {
    nowNs: (() => { let calls = 0; return () => {
      const current = BigInt(calls) * 15_000_000n;
      calls += 1;
      return current;
    }; })(),
    fetchImpl: (() => { let requestsMade = 0; return async () => {
      requestsMade += 1;
      if (requestsMade === 3 || requestsMade === 4) throw new Error('SIMULATED_TIMEOUT');
      return fakeResponse();
    }; })(),
  });
  assert.equal(partialSamples.pingMs, 15);
  assert.equal(partialSamples.samplesMs.length, 1);
  assert.equal(partialSamples.ok, false);
  assert.equal(partialSamples.error, 'INSUFFICIENT_LATENCY_SAMPLES');

  const invalid = await probeSpeedTestServer({ ...server, getIpURL: undefined }, {
    fetchImpl: async () => { throw new Error('Invalid server should not be requested.'); },
  });
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /getIpURL/);
});

test('available speed-test catalog excludes every node that failed its live HTTP probe', async () => {
  const servers = [
    { id: 11, name: 'Healthy node', city: 'Tokyo', country: 'Japan' },
    { id: 12, name: 'Offline node', city: 'Seattle', country: 'United States' },
  ];
  const available = await getAvailableSpeedTestServers({
    servers,
    probeServerImpl: async (server) => server.id === 11
      ? { ok: true, pingMs: 28, samplesMs: [28, 27, 29], server }
      : { ok: false, pingMs: null, samplesMs: [], error: 'TIMEOUT', server },
  });

  assert.deepEqual(available.map((server) => server.id), ['11']);
  assert.equal(available[0].available, true);
  assert.equal(available[0].name, 'Healthy node');
});

test('selectNearestSpeedTestServers orders reachable nodes by measured latency with bounded concurrency', async () => {
  const servers = Array.from({ length: 12 }, (_, index) => ({ id: `node-${index}`, name: `Node ${index}` }));
  const latencies = { 'node-0': 90, 'node-1': 12, 'node-2': 35, 'node-3': 12 };
  let active = 0;
  let peak = 0;
  let probes = 0;
  const ordered = await selectNearestSpeedTestServers(servers, {
    probeServerImpl: async (server) => {
      active += 1;
      peak = Math.max(peak, active);
      probes += 1;
      await new Promise((resolve) => setImmediate(resolve));
      active -= 1;
      if (server.id === 'node-4') return { ok: false, pingMs: null, server };
      return { ok: true, pingMs: latencies[server.id] ?? 50 + Number(server.id.split('-')[1]), server };
    },
  });

  assert.equal(probes, servers.length);
  assert.ok(peak <= 8);
  assert.deepEqual(ordered.slice(0, 4).map((result) => result.server.id), ['node-1', 'node-3', 'node-2', 'node-5']);
  assert.equal(ordered.some((result) => result.server.id === 'node-4'), false);
});

test('IP-based location estimates order available nodes geographically without changing automatic latency selection', async () => {
  const nakhodka = { latitude: 42.82, longitude: 132.88 };
  const tokyo = { latitude: 35.6762, longitude: 139.6503 };
  const singapore = { latitude: 1.3521, longitude: 103.8198 };
  const tokyoDistance = calculateDistanceKm(nakhodka, tokyo);
  assert.ok(tokyoDistance > 900 && tokyoDistance < 1100);
  assert.equal(normalizeSpeedTestLocation({ latitude: null, longitude: 0 }), null);
  assert.equal(normalizeSpeedTestLocation({ latitude: 91, longitude: 0 }), null);

  const servers = [
    { id: 1, name: 'Singapore node', city: 'Singapore', country: 'Singapore', latitude: singapore.latitude, longitude: singapore.longitude },
    { id: 2, name: 'Tokyo node', city: 'Tokyo', country: 'Japan', latitude: tokyo.latitude, longitude: tokyo.longitude },
  ];
  const probeServerImpl = async (server) => ({
    ok: true,
    pingMs: server.id === 1 ? 10 : 80,
    samplesMs: [server.id === 1 ? 10 : 80],
    server,
  });
  const available = await getAvailableSpeedTestServers({ servers, location: nakhodka, probeServerImpl });
  const automatic = await selectNearestSpeedTestServers(servers, { location: nakhodka, probeServerImpl });

  assert.deepEqual(available.map((server) => server.id), ['2', '1']);
  assert.equal(available[0].available, true);
  assert.ok(Math.abs(available[0].distanceKm - tokyoDistance) < 0.1);
  assert.equal(available[0].httpLatencyMs, 80);
  assert.deepEqual(automatic.map((probe) => probe.server.id), [1, 2]);
});

test('automatic server ranking penalizes latency spread and keeps the nearest region in its calibrated shortlist', () => {
  const stable = getSpeedTestLatencyStats([79, 80, 81], 80);
  const variable = getSpeedTestLatencyStats([5, 80, 81], 80);
  assert.equal(stable.latencyMedianMs, 80);
  assert.equal(stable.latencyIqrMs, 1);
  assert.equal(stable.selectionLatencyMs, 80.5);
  assert.equal(variable.latencyMedianMs, 80);
  assert.ok(variable.selectionLatencyMs > stable.selectionLatencyMs);

  const location = { latitude: 43.1155, longitude: 131.8855 };
  const probes = [
    { ok: true, server: { id: 'amsterdam', name: 'Amsterdam', latitude: 52.3676, longitude: 4.9041 }, distanceKm: 7_500, selectionLatencyMs: 20 },
    { ok: true, server: { id: 'frankfurt', name: 'Frankfurt', latitude: 50.1109, longitude: 8.6821 }, distanceKm: 7_300, selectionLatencyMs: 25 },
    { ok: true, server: { id: 'tokyo', name: 'Tokyo', latitude: 35.6762, longitude: 139.6503 }, distanceKm: 1_060, selectionLatencyMs: 80 },
    { ok: true, server: { id: 'singapore', name: 'Singapore', latitude: 1.3521, longitude: 103.8198 }, distanceKm: 4_600, selectionLatencyMs: 45 },
  ];
  const candidates = selectAutomaticSpeedTestCandidates(probes, location);
  assert.deepEqual(candidates.map((probe) => probe.server.id), ['amsterdam', 'frankfurt', 'tokyo']);

  const slowerNearNode = scoreAutomaticSpeedTestCandidate({ selectionLatencyMs: 50 }, { downloadMbps: 5, uploadMbps: 5 });
  const fasterFarNode = scoreAutomaticSpeedTestCandidate({ selectionLatencyMs: 100 }, { downloadMbps: 100, uploadMbps: 50 });
  assert.ok(fasterFarNode > slowerNearNode);
  assert.equal(scoreAutomaticSpeedTestCandidate({ selectionLatencyMs: 40 }, { downloadMbps: null, uploadMbps: null }), null);
});

test('manual speed test probes and uses only the selected bundled server', async () => {
  let clock = 0n;
  const servers = [
    { id: 1, name: 'Far node', city: 'Helsinki', country: 'Finland', latitude: 60.1699, longitude: 24.9384, server: 'https://far.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'Far operator' },
    { id: 2, name: 'Tokyo node', city: 'Tokyo', cityRu: 'Токио', country: 'Japan', countryRu: 'Япония', latitude: 35.6762, longitude: 139.6503, server: 'https://tokyo.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'Tokyo operator' },
  ];
  const probed = [];
  const requestedHosts = new Set();
  const result = await runInternetSpeedTest({
    servers,
    selectedServerId: '2',
    location: { latitude: 42.82, longitude: 132.88 },
    probeServerImpl: async (server) => {
      probed.push(server.id);
      return { ok: true, pingMs: 17, samplesMs: [17, 18, 16], server };
    },
    nowNs: () => { const current = clock; clock += 1_000_000_000n; return current; },
    randomBytes: (size) => Buffer.alloc(size),
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      requestedHosts.add(parsed.hostname);
      if (init.method === 'POST') return fakeResponse();
      const chunks = Number(parsed.searchParams.get('ckSize')) || 1;
      return fakeResponse({ byteLength: chunks * LIBRESPEED_CHUNK_BYTES });
    },
  });

  assert.deepEqual(probed, [2]);
  assert.deepEqual([...requestedHosts], ['tokyo.test']);
  assert.equal(result.serverId, '2');
  assert.equal(result.serverName, 'Tokyo node');
  assert.equal(result.serverSelection, 'manual');
  assert.ok(result.serverDistanceKm > 900 && result.serverDistanceKm < 1100);
});

test('manual selection does not silently fall back when the chosen node fails calibration', async () => {
  const server = {
    id: 3,
    name: 'Offline node',
    server: 'https://offline.test/',
    dlURL: 'backend/garbage.php',
    ulURL: 'backend/empty.php',
    pingURL: 'backend/empty.php',
    getIpURL: 'backend/getIP.php',
    sponsorName: 'Test operator',
  };
  const requestedHosts = [];
  await assert.rejects(runInternetSpeedTest({
    servers: [server],
    selectedServerId: '3',
    probeServerImpl: async (candidate) => ({ ok: true, pingMs: 15, samplesMs: [14, 15, 16], server: candidate }),
    randomBytes: (size) => Buffer.alloc(size),
    fetchImpl: async (url) => {
      requestedHosts.push(new URL(url).hostname);
      return fakeResponse({ status: 503 });
    },
  }), (error) => error.status === 503 && error.code === 'SPEED_TEST_SERVER_CALIBRATION_FAILED');

  assert.ok(requestedHosts.length > 0);
  assert.ok(requestedHosts.every((host) => host === 'offline.test'));
});

test('normalizeSelectedSpeedServerId only accepts IDs from the bundled catalog', () => {
  assert.equal(normalizeSelectedSpeedServerId(null), null);
  assert.equal(normalizeSelectedSpeedServerId('auto'), null);
  assert.equal(normalizeSelectedSpeedServerId(String(DEFAULT_SPEED_TEST_SERVERS[0].id)), String(DEFAULT_SPEED_TEST_SERVERS[0].id));
  assert.throws(() => normalizeSelectedSpeedServerId('https://example.test/'), /INVALID_SPEED_TEST_SERVER_ID/);
});

test('runInternetSpeedTest ranks a calibrated shortlist instead of running the first low-latency node', async () => {
  let clock = 0n;
  const servers = [
    { id: 1, name: 'Far node', server: 'https://far.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'Far operator' },
    { id: 2, name: 'Tokyo, Japan', server: 'https://tokyo.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'Tokyo operator' },
  ];
  const requestedHosts = new Set();
  const pingTargets = [];
  const result = await runInternetSpeedTest({
    servers,
    pingImpl: async (host, settings) => {
      pingTargets.push({ host, settings });
      return { tested: true, reachable: true, ms: 12, minMs: 11, maxMs: 13, replies: 3, attempts: 3, lossPercent: 0 };
    },
    probeServerImpl: async (server) => ({
      ok: true,
      pingMs: server.id === 2 ? 7 : 80,
      samplesMs: server.id === 2 ? [7, 6, 8] : [80, 81, 79],
      server,
    }),
    nowNs: () => { const current = clock; clock += 1_000_000_000n; return current; },
    randomBytes: (size) => Buffer.alloc(size),
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      requestedHosts.add(parsed.hostname);
      if (init.method === 'POST') return fakeResponse();
      const chunks = Number(parsed.searchParams.get('ckSize')) || 1;
      return fakeResponse({ byteLength: chunks * LIBRESPEED_CHUNK_BYTES });
    },
  });

  assert.equal(result.serverName, 'Tokyo, Japan');
  assert.equal(result.serverSponsor, 'Tokyo operator');
  assert.equal(result.serverPingMs, 7);
  assert.equal(result.icmpPing.ms, 12);
  assert.equal(result.icmpPing.reachable, true);
  assert.deepEqual(pingTargets, [
    { host: 'tokyo.test', settings: { attempts: 3, timeoutMs: 1000 } },
    { host: 'tokyo.test', settings: { attempts: 5, timeoutMs: 1000, intervalMs: 500 } },
    { host: 'tokyo.test', settings: { attempts: 5, timeoutMs: 1000, intervalMs: 500 } },
  ]);
  assert.equal(result.serverSelection, 'automatic');
  assert.equal(result.serverSelectionStrategy, 'calibrated-shortlist-v1');
  assert.ok(requestedHosts.has('tokyo.test'));
  assert.ok(requestedHosts.has('far.test'), 'The latency runner-up is briefly calibrated before selecting a full-test server.');
  assert.equal(requestedHosts.has('speed.cloudflare.com'), false);
  assert.equal(result.selectionDiagnostics.selectedServerId, '2');
  assert.equal(result.selectionDiagnostics.candidateCount, 2);
  assert.ok(result.totalDataBytes <= result.dataLimitBytes);
  assert.match(result.note, /calibrates up to three nodes/i);
});

test('automatic speed selection can prefer a faster calibrated nearby node over a lower-latency node', async () => {
  let clock = 0n;
  const servers = [
    { id: 51, name: 'Amsterdam, Netherlands', city: 'Amsterdam', country: 'Netherlands', latitude: 52.3676, longitude: 4.9041, server: 'https://ams.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'AMS operator' },
    { id: 82, name: 'Tokyo, Japan', city: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, server: 'https://tokyo.test/', dlURL: 'backend/garbage.php', ulURL: 'backend/empty.php', pingURL: 'backend/empty.php', getIpURL: 'backend/getIP.php', sponsorName: 'Tokyo operator' },
  ];
  const result = await runInternetSpeedTest({
    servers,
    location: { latitude: 43.1155, longitude: 131.8855 },
    probeServerImpl: async (server) => {
      const samplesMs = server.id === 51 ? [19, 20, 21] : [98, 100, 102];
      return { ok: true, pingMs: server.id === 51 ? 20 : 100, samplesMs, server };
    },
    nowNs: () => clock,
    randomBytes: (size) => Buffer.alloc(size),
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      const phase = parsed.searchParams.get('dnspulse') || '';
      const isTokyo = parsed.hostname === 'tokyo.test';
      const durationMs = phase.includes('selection-download')
        ? (isTokyo ? 100 : 500)
        : (phase.includes('selection-upload') ? (isTokyo ? 50 : 250) : 120);
      clock += BigInt(durationMs) * 1_000_000n;
      if (String(init.method || 'GET').toUpperCase() === 'POST') return fakeResponse();
      if (parsed.pathname.endsWith('/backend/empty.php')) return fakeResponse();
      const chunks = Number(parsed.searchParams.get('ckSize')) || 1;
      return fakeResponse({ byteLength: chunks * LIBRESPEED_CHUNK_BYTES });
    },
  });

  assert.equal(result.serverId, '82');
  assert.equal(result.serverName, 'Tokyo, Japan');
  assert.equal(result.serverDistanceKm < 1_100, true);
  assert.equal(result.selectionDiagnostics.candidateCount, 2);
  assert.equal(result.selectionDiagnostics.candidates.find((candidate) => candidate.serverId === '51').selected, false);
  assert.equal(result.selectionDiagnostics.candidates.find((candidate) => candidate.serverId === '82').selected, true);
  assert.ok(result.selectionDiagnostics.candidates.find((candidate) => candidate.serverId === '82').qualityScore
    > result.selectionDiagnostics.candidates.find((candidate) => candidate.serverId === '51').qualityScore);
  assert.ok(result.totalDataBytes <= result.dataLimitBytes);
});

test('runInternetSpeedTest streams selection, live throughput and final progress updates', async () => {
  let clock = 0n;
  let downloadBatchStart = null;
  let uploadBatchStart = null;
  const progress = [];
  const result = await runInternetSpeedTest({
    host: 'https://speed.test',
    nowNs: () => clock,
    randomBytes: (size) => Buffer.alloc(size),
    onProgress: (event) => progress.push(event),
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      const bytes = Number(parsed.searchParams.get('bytes')) || 1;
      if (init.method === 'POST' && Buffer.isBuffer(init.body)) {
        clock += 500_000_000n;
        return fakeResponse();
      }
      if (init.method === 'POST') {
        if (uploadBatchStart === null) uploadBatchStart = clock;
        let received = 0;
        for await (const chunk of init.body) received += chunk.length;
        assert.ok(received > 0);
        clock = uploadBatchStart + 4_500_000_000n;
        return fakeResponse();
      }
      if (bytes === 1) {
        clock += 10_000_000n;
        return fakeResponse({ byteLength: 1 });
      }
      if (bytes === CALIBRATION_BYTES) {
        clock += 500_000_000n;
        return fakeResponse({ byteLength: bytes });
      }
      if (downloadBatchStart === null) downloadBatchStart = clock;
      let read = false;
      return {
        ok: true,
        status: 200,
        body: {
          getReader: () => ({
            read: async () => {
              if (read) return { done: true };
              read = true;
              clock = downloadBatchStart + 4_500_000_000n;
              return { done: false, value: { byteLength: bytes } };
            },
            releaseLock() {},
          }),
        },
      };
    },
  });

  assert.equal(result.provider, 'Cloudflare fallback');
  assert.ok(progress.some((event) => event.phase === 'selection'));
  assert.ok(progress.some((event) => event.phase === 'download' && event.currentMbps > 0));
  assert.ok(progress.some((event) => event.phase === 'upload' && event.currentMbps > 0));
  assert.ok(progress.some((event) => event.phase === 'complete' && event.downloadMbps === result.downloadMbps));
});

test('runInternetSpeedTest falls back to Cloudflare only after community calibration fails', async () => {
  let clock = 0n;
  const server = {
    id: 501,
    name: 'Offline during transfer test',
    server: 'https://offline.test/',
    dlURL: 'backend/garbage.php',
    ulURL: 'backend/empty.php',
    pingURL: 'backend/empty.php',
    getIpURL: 'backend/getIP.php',
    sponsorName: 'Test operator',
  };
  const requestedHosts = [];
  const result = await runInternetSpeedTest({
    servers: [server],
    probeServerImpl: async (candidate) => ({ ok: true, pingMs: 15, samplesMs: [14, 15, 16], server: candidate }),
    nowNs: () => { const current = clock; clock += 200_000_000n; return current; },
    randomBytes: (size) => Buffer.alloc(size),
    fetchImpl: async (url, init) => {
      const parsed = new URL(url);
      requestedHosts.push(parsed.hostname);
      if (parsed.hostname === 'offline.test') return fakeResponse({ status: 503 });
      if (init.method === 'POST') return fakeResponse();
      return fakeResponse({ byteLength: Number(parsed.searchParams.get('bytes')) || 1 });
    },
  });

  assert.equal(result.provider, 'Cloudflare fallback');
  assert.equal(result.serverSelection, 'cloudflare-anycast-fallback');
  assert.equal(result.serverSponsor, 'Cloudflare');
  assert.ok(requestedHosts.includes('offline.test'));
  assert.ok(requestedHosts.includes('speed.cloudflare.com'));
  assert.match(result.note, /fallback/i);
});
