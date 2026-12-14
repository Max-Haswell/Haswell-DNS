'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');

async function startServer() {
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let startupTimer;
  const baseUrl = await new Promise((resolve, reject) => {
    startupTimer = setTimeout(() => reject(new Error(`Server startup timed out. ${output}`)), 5000);
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
      const match = output.match(/DNS Pulse запущен: http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(startupTimer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.once('error', (error) => {
      clearTimeout(startupTimer);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(startupTimer);
      reject(new Error(`Server exited before startup (${code}). ${output}`));
    });
  });
  return { child, baseUrl };
}

async function postJson(baseUrl, pathname, body) {
  return fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('serves the advanced tools and validates the new API request shapes', async (context) => {
  const { child, baseUrl } = await startServer();
  context.after(() => child.kill('SIGTERM'));

  const [home, advanced] = await Promise.all([
    fetch(`${baseUrl}/`),
    fetch(`${baseUrl}/advanced.js`),
  ]);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /advanced\.js/);
  assert.equal(advanced.status, 200);
  assert.match(advanced.headers.get('content-type'), /javascript/);
  assert.match(await advanced.text(), /DNS over TLS|DoH \/ DoT|DoH/);

  const family = await postJson(baseUrl, '/api/address-family-test', {
    servers: [{ address: '1.1.1.1', family: 5 }],
  });
  assert.equal(family.status, 400);

  const invalidTransportMode = await postJson(baseUrl, '/api/test', {
    servers: [{ address: '1.1.1.1' }],
    settings: { transportMode: 'auto' },
  });
  assert.equal(invalidTransportMode.status, 400);

  const invalidWarmupSetting = await postJson(baseUrl, '/api/test', {
    servers: [{ address: '1.1.1.1' }],
    settings: { warmup: 'yes' },
  });
  assert.equal(invalidWarmupSetting.status, 400);

  const invalidCacheProbeSetting = await postJson(baseUrl, '/api/test', {
    servers: [{ address: '1.1.1.1' }],
    settings: { cacheProbe: 1 },
  });
  assert.equal(invalidCacheProbeSetting.status, 400);

  const streamedDns = await postJson(baseUrl, '/api/test', {
    servers: [{ address: 'not-an-ip-address' }],
    settings: { mode: 'dns', timeoutMs: 2000, attempts: 1, warmup: true, cacheProbe: true },
    stream: true,
  });
  assert.equal(streamedDns.status, 200);
  const dnsStreamTimeoutMs = Number(streamedDns.headers.get('x-dns-pulse-test-timeout-ms'));
  assert.ok(dnsStreamTimeoutMs > 40_750, `Expected a timeout budget based on bounded adaptive retries, received ${dnsStreamTimeoutMs} ms`);
  const streamedDnsEvents = (await streamedDns.text()).trim().split(/\r?\n/).map((line) => JSON.parse(line));
  assert.equal(streamedDnsEvents[0].type, 'start');
  assert.equal(streamedDnsEvents.at(-1).type, 'done');
  assert.equal(streamedDnsEvents.filter((event) => event.type === 'result').length, 1);

  const secureDns = await postJson(baseUrl, '/api/secure-dns-test', { providerIds: [] });
  assert.equal(secureDns.status, 400);

  const invalidSpeedLocation = await postJson(baseUrl, '/api/speed-test/servers', {
    location: { latitude: 91, longitude: 132.88 },
  });
  assert.equal(invalidSpeedLocation.status, 400);

  const invalidSpeedServer = await postJson(baseUrl, '/api/speed-test', {
    selectedServerId: 'https://example.test/',
  });
  assert.equal(invalidSpeedServer.status, 400);

  const invalidStreamSpeedServer = await postJson(baseUrl, '/api/speed-test/stream', {
    selectedServerId: 'https://example.test/',
  });
  assert.equal(invalidStreamSpeedServer.status, 400);

  const invalidSpeedOptions = await postJson(baseUrl, '/api/speed-test/stream', { streamCount: 3, maxDataMb: 80 });
  assert.equal(invalidSpeedOptions.status, 400);

  const invalidRouterHost = await postJson(baseUrl, '/api/router-profile', {
    host: '8.8.8.8', protocol: 'http', port: 49000, username: 'admin', password: 'secret',
  });
  assert.equal(invalidRouterHost.status, 400);

  const resolverIcon = await fetch(`${baseUrl}/icons/dns.svg`);
  assert.equal(resolverIcon.status, 200);
  assert.match(await resolverIcon.text(), /<svg/);

  const gcoreIcon = await fetch(`${baseUrl}/icons/gcore.svg`);
  assert.equal(gcoreIcon.status, 200);
  assert.match(await gcoreIcon.text(), /<svg/);

  const providerIconNames = ['comss', 'controld', 'alternate-dns', 'neustar', 'dnswatch', 'safesurfer', 'freenom'];
  const providerIcons = await Promise.all(providerIconNames.map((name) => fetch(`${baseUrl}/icons/${name}.svg`)));
  for (const icon of providerIcons) {
    assert.equal(icon.status, 200);
    assert.match(await icon.text(), /<svg/);
  }

  const oversizedTest = await postJson(baseUrl, '/api/test', {
    servers: Array.from({ length: 97 }, (_, index) => ({ name: `DNS ${index}`, address: `192.0.2.${(index % 250) + 1}` })),
  });
  assert.equal(oversizedTest.status, 400);

  const oversizedFamilyTest = await postJson(baseUrl, '/api/address-family-test', {
    servers: Array.from({ length: 129 }, (_, index) => ({ name: `DNS ${index}`, address: '192.0.2.1', family: 4 })),
  });
  assert.equal(oversizedFamilyTest.status, 400);

  const trace = await postJson(baseUrl, '/api/route-trace', { address: '-n; harmless-looking-invalid-input' });
  assert.equal(trace.status, 400);
});
