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
  const advancedSource = await advanced.text();
  assert.match(advancedSource, /DNS over TLS|DoH \/ DoT|DoH/);
  assert.match(advancedSource, /domainLabTitle/);
  assert.match(advancedSource, /domain-tools\/audit/);
  assert.match(advancedSource, /domain-export-package/);

  const family = await postJson(baseUrl, '/api/address-family-test', {
    servers: [{ address: '1.1.1.1', family: 5 }],
  });
  assert.equal(family.status, 400);

  const [networkRoutes, dnsEnvironment, pingTargets, speedServerCatalog] = await Promise.all([
    fetch(`${baseUrl}/api/network-routes`),
    fetch(`${baseUrl}/api/dns-environment`),
    fetch(`${baseUrl}/api/ping-lab/targets`),
    fetch(`${baseUrl}/api/speed-test/catalog`),
  ]);
  assert.equal(networkRoutes.status, 200);
  const routeProfile = await networkRoutes.json();
  assert.equal(typeof routeProfile.checkedAt, 'string');
  assert.ok(routeProfile.routes === null || typeof routeProfile.routes === 'object');
  assert.equal(dnsEnvironment.status, 200);
  const environment = await dnsEnvironment.json();
  assert.ok(Array.isArray(environment.configuredDnsServers));
  assert.ok(Array.isArray(environment.localAddresses));
  assert.equal(typeof environment.vpnLikelyActive, 'boolean');
  assert.match(environment.limitation, /browser-specific secure-DNS/i);
  assert.equal(pingTargets.status, 200);
  const pingCatalog = await pingTargets.json();
  assert.ok(Array.isArray(pingCatalog.targets));
  assert.ok(pingCatalog.targets.some((target) => target.address === '1.1.1.1'));
  assert.ok(Array.isArray(pingCatalog.localAddresses));
  assert.equal(speedServerCatalog.status, 200);
  const speedCatalog = await speedServerCatalog.json();
  assert.ok(Array.isArray(speedCatalog.servers));
  assert.ok(speedCatalog.servers.length >= 2);
  assert.ok(speedCatalog.servers.every((server) => typeof server.id === 'string'));

  const invalidPingDuration = await postJson(baseUrl, '/api/ping-lab', {
    targets: ['1.1.1.1'], durationSec: 10,
  });
  assert.equal(invalidPingDuration.status, 400);
  const invalidPingFamily = await postJson(baseUrl, '/api/ping-lab', {
    targets: ['1.1.1.1'], family: 'ipv5',
  });
  assert.equal(invalidPingFamily.status, 400);
  if (pingCatalog.localAddresses.length) {
    const invalidPingCompareBinding = await postJson(baseUrl, '/api/ping-lab', {
      targets: ['one.one.one.one'], family: 'compare', sourceAddress: pingCatalog.localAddresses[0].address,
    });
    assert.equal(invalidPingCompareBinding.status, 400);
  }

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
    settings: { mode: 'dns', timeoutMs: 2000, attempts: 1, cacheProbe: true },
    stream: true,
  });
  assert.equal(streamedDns.status, 200);
  const dnsStreamTimeoutMs = Number(streamedDns.headers.get('x-dns-pulse-test-timeout-ms'));
  assert.equal(dnsStreamTimeoutMs, 116_550, 'The server budget must include the default warm-up query.');
  const streamedDnsEvents = (await streamedDns.text()).trim().split(/\r?\n/).map((line) => JSON.parse(line));
  assert.equal(streamedDnsEvents[0].type, 'start');
  assert.equal(streamedDnsEvents.at(-1).type, 'done');
  assert.equal(streamedDnsEvents.at(-1).settings.warmup, true, 'Omitting warm-up from the client request must preserve its enabled-by-default behavior.');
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
  const invalidSpeedMode = await postJson(baseUrl, '/api/speed-test/stream', { speedMode: 'turbo' });
  assert.equal(invalidSpeedMode.status, 400);
  const invalidSpeedBudget = await postJson(baseUrl, '/api/speed-test/stream', { maxDataMb: 25, budgetBytes: 4_999_999 });
  assert.equal(invalidSpeedBudget.status, 400);
  const invalidCustomSpeedServer = await postJson(baseUrl, '/api/speed-test/stream', { customServerUrl: 'http://speed.example.test/' });
  assert.equal(invalidCustomSpeedServer.status, 400);
  const invalidFullDuplex = await postJson(baseUrl, '/api/speed-test/stream', { fullDuplex: 'yes' });
  assert.equal(invalidFullDuplex.status, 400);

  const invalidRouterHost = await postJson(baseUrl, '/api/router-profile', {
    host: '8.8.8.8', protocol: 'http', port: 49000, username: 'admin', password: 'secret',
  });
  assert.equal(invalidRouterHost.status, 400);

  const invalidDomainAudit = await postJson(baseUrl, '/api/domain-tools/audit', { domain: 'localhost' });
  assert.equal(invalidDomainAudit.status, 400);
  const invalidDomainAuditType = await postJson(baseUrl, '/api/domain-tools/audit', { domain: 'example.com', recordType: 'AXFR' });
  assert.equal(invalidDomainAuditType.status, 400);
  const invalidDomainResolverGroup = await postJson(baseUrl, '/api/domain-tools/audit', { domain: 'example.com', lanResolvers: ['hostname.example'] });
  assert.equal(invalidDomainResolverGroup.status, 400);
  const invalidDomainSelector = await postJson(baseUrl, '/api/domain-tools/audit', { domain: 'example.com', dkimSelector: 'bad.selector' });
  assert.equal(invalidDomainSelector.status, 400);
  const invalidDomainTimeout = await postJson(baseUrl, '/api/domain-tools/audit', { domain: 'example.com', timeoutMs: 20_000 });
  assert.equal(invalidDomainTimeout.status, 400);
  const invalidDnsSnapshot = await postJson(baseUrl, '/api/domain-tools/snapshot', { domain: 'example.com', types: ['AXFR'] });
  assert.equal(invalidDnsSnapshot.status, 400);
  const invalidFailover = await postJson(baseUrl, '/api/domain-tools/failover', { domain: 'example.com', resolvers: ['not-an-ip'] });
  assert.equal(invalidFailover.status, 400);
  const invalidFailoverType = await postJson(baseUrl, '/api/domain-tools/failover', { domain: 'example.com', resolvers: ['1.1.1.1'], recordType: 'AXFR' });
  assert.equal(invalidFailoverType.status, 400);
  const unconfirmedAxfr = await postJson(baseUrl, '/api/domain-tools/axfr', { domain: 'example.com' });
  assert.equal(unconfirmedAxfr.status, 400);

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
