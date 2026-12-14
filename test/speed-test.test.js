'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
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
  measureHttpBatch,
  measureHttpTransfer,
  normalizeSelectedSpeedServerId,
  normalizeSpeedTestLocation,
  probeSpeedTestServer,
  runInternetSpeedTest,
  selectNearestSpeedTestServers,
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

  const invalid = await probeSpeedTestServer({ ...server, getIpURL: undefined }, {
    fetchImpl: async () => { throw new Error('Invalid server should not be requested.'); },
  });
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /getIpURL/);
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

test('runInternetSpeedTest selects the lowest-latency reachable community node', async () => {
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
  assert.deepEqual(pingTargets, [{ host: 'tokyo.test', settings: { attempts: 3, timeoutMs: 1000 } }]);
  assert.equal(result.serverSelection, 'automatic');
  assert.ok(requestedHosts.has('tokyo.test'));
  assert.equal(requestedHosts.has('far.test'), false);
  assert.equal(requestedHosts.has('speed.cloudflare.com'), false);
  assert.match(result.note, /bundled LibreSpeed list/i);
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
