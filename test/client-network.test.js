'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const APP_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const INDEX_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

function loadClientContext(name, nextName, extraGlobals = {}) {
  const startMarkers = [`async function ${name}(`, `function ${name}(`];
  const starts = startMarkers.map((marker) => APP_SOURCE.indexOf(marker)).filter((index) => index >= 0);
  const endMarkers = [`\nasync function ${nextName}(`, `\nfunction ${nextName}(`];
  const ends = endMarkers
    .map((marker) => APP_SOURCE.indexOf(marker))
    .filter((index) => index >= 0);
  const start = starts.length ? Math.min(...starts) : -1;
  const end = ends.filter((index) => index > start).sort((a, b) => a - b)[0] ?? -1;
  assert.notEqual(start, -1, `Missing ${name} in public/app.js`);
  assert.notEqual(end, -1, `Missing ${nextName} after ${name} in public/app.js`);

  const context = vm.createContext({
    AbortController,
    Promise,
    TextDecoder,
    Uint8Array,
    clearTimeout,
    setTimeout,
    t: (key) => key,
    ...extraGlobals,
  });
  vm.runInContext(APP_SOURCE.slice(start, end), context, { filename: 'public/app.js' });
  return context;
}

function loadClientFunction(name, nextName, extraGlobals = {}) {
  return loadClientContext(name, nextName, extraGlobals)[name];
}

test('all UI element references have a matching DOM binding', () => {
  const declaration = APP_SOURCE.match(/const elements = \{([\s\S]*?)\n\};/);
  assert.ok(declaration, 'Missing the elements DOM binding map');
  const declared = new Set([...declaration[1].matchAll(/^\s{2}([A-Za-z_$][\w$]*):/gm)].map((match) => match[1]));
  const referenced = new Set([...APP_SOURCE.matchAll(/\belements\.([A-Za-z_$][\w$]*)/g)].map((match) => match[1]));
  const missing = [...referenced].filter((name) => !declared.has(name)).sort();

  assert.deepEqual(missing, []);
});

test('every app.js DOM id reference exists in index.html', () => {
  const referenced = new Set([...APP_SOURCE.matchAll(/document\.getElementById\('([^']+)'\)/g)].map((match) => match[1]));
  const declared = new Set([...INDEX_SOURCE.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const missing = [...referenced].filter((id) => !declared.has(id)).sort();
  assert.deepEqual(missing, []);
});

test('the header credits Max_Haswell and exposes accessible ICMP and DNS sort controls', () => {
  assert.match(INDEX_SOURCE, /<span class="brand-author">Автор: Max_Haswell<\/span>/);
  assert.match(INDEX_SOURCE, /<th[^>]*data-sort-header="ping"[^>]*>[\s\S]*?data-sort-key="ping"/);
  assert.match(INDEX_SOURCE, /<th[^>]*data-sort-header="dns"[^>]*>[\s\S]*?data-sort-key="dns"/);
  assert.match(INDEX_SOURCE, /data-sort-key="ping" aria-pressed="false"/);
});

test('ping refresh updates only changed table cells while retaining DNS cell nodes', () => {
  const context = loadClientContext('syncElementAttributes', 'syncResultRows');
  const makeElement = (tagName, attributes, innerHTML, children = []) => {
    const values = new Map(Object.entries(attributes));
    return {
      tagName,
      children,
      innerHTML,
      get attributes() { return [...values].map(([name, value]) => ({ name, value })); },
      hasAttribute: (name) => values.has(name),
      getAttribute: (name) => values.get(name) ?? null,
      setAttribute: (name, value) => values.set(name, String(value)),
      removeAttribute: (name) => values.delete(name),
    };
  };
  const serverCell = makeElement('TD', {}, 'Cloudflare');
  const pingCell = makeElement('TD', { class: 'latency-cell' }, '31 ms');
  const dnsCell = makeElement('TD', { class: 'dns-cell' }, '18 ms');
  const statusCell = makeElement('TD', {}, 'Available');
  const currentRow = makeElement('TR', { class: 'provider-result-row', 'data-row-key': 'provider:cloudflare' }, '', [serverCell, pingCell, dnsCell, statusCell]);
  const nextRow = makeElement('TR', { class: 'provider-result-row', 'data-row-key': 'provider:cloudflare' }, '', [
    makeElement('TD', {}, 'Cloudflare'),
    makeElement('TD', { class: 'latency-cell' }, '8 ms'),
    makeElement('TD', { class: 'dns-cell' }, '18 ms'),
    makeElement('TD', {}, 'Available'),
  ]);

  context.syncResultRow(currentRow, nextRow);

  assert.equal(currentRow.children[1], pingCell);
  assert.equal(pingCell.innerHTML, '8 ms');
  assert.equal(currentRow.children[2], dnsCell);
  assert.equal(dnsCell.innerHTML, '18 ms');
});

test('JSON requests settle at their deadline even when fetch ignores abort', async () => {
  let observedSignal;
  const requestJson = loadClientFunction('requestJson', 'loadAppInfo', {
    fetch: (_url, options) => {
      observedSignal = options.signal;
      return new Promise(() => {});
    },
  });

  const startedAt = Date.now();
  await assert.rejects(requestJson('/stalled', {}, 40), (error) => error.message === 'requestTimedOut');

  assert.equal(observedSignal.aborted, true);
  assert.ok(Date.now() - startedAt < 1000, 'a stalled request should not keep the UI waiting');
});

test('ISP labels are normalized across common public IP lookup response shapes', () => {
  const getInternetProviderLabel = loadClientFunction('getInternetProviderLabel', 'loadExternalNetworkInfo');

  assert.equal(getInternetProviderLabel({ connection: { isp: 'Example ISP' } }), 'Example ISP');
  assert.equal(getInternetProviderLabel({ org: 'AS64500 Example Network' }), 'Example Network');
  assert.equal(getInternetProviderLabel({ company: { name: 'Example Company' } }), 'Example Company');
  assert.equal(getInternetProviderLabel({ isp: 'Example ISP' }), 'Example ISP');
  assert.equal(getInternetProviderLabel({ as: 'AS64502 Example Transit' }), 'Example Transit');
  assert.equal(getInternetProviderLabel({ connection: { isp: 'unknown', org: 'AS64501 Fallback Carrier' } }), 'Fallback Carrier');
  assert.equal(getInternetProviderLabel({ org: 'unknown' }), null);
});

test('IP geolocation parsing accepts common provider shapes and validates coordinates', () => {
  const parseIpGeolocation = loadClientFunction('parseIpGeolocation', 'lookupExternalNetworkSource');
  const ipapi = JSON.parse(JSON.stringify(parseIpGeolocation({
    city: 'Nakhodka',
    region: 'Primorsky Krai',
    country_name: 'Russia',
    country_code: 'ru',
    latitude: 42.82,
    longitude: 132.88,
  })));
  const ipinfo = JSON.parse(JSON.stringify(parseIpGeolocation({
    city: 'Nakhodka',
    region: 'Primorsky Krai',
    country: 'RU',
    loc: '42.82,132.88',
  })));
  const nested = JSON.parse(JSON.stringify(parseIpGeolocation({
    location: { city: 'Nakhodka', state: 'Primorsky Krai', country: 'Russia', latitude: 42.82, longitude: 132.88 },
  })));
  const invalidCoordinates = JSON.parse(JSON.stringify(parseIpGeolocation({
    city: 'Example City',
    latitude: 91,
    longitude: 181,
  })));

  assert.deepEqual(ipapi, {
    city: 'Nakhodka', region: 'Primorsky Krai', country: 'Russia', countryCode: 'RU', latitude: 42.82, longitude: 132.88,
  });
  assert.deepEqual(ipinfo, {
    city: 'Nakhodka', region: 'Primorsky Krai', country: null, countryCode: 'RU', latitude: 42.82, longitude: 132.88,
  });
  assert.equal(nested.city, 'Nakhodka');
  assert.equal(nested.region, 'Primorsky Krai');
  assert.equal(nested.country, 'Russia');
  assert.equal(nested.latitude, 42.82);
  assert.equal(invalidCoordinates.latitude, null);
  assert.equal(invalidCoordinates.longitude, null);
});

test('public IP validation accepts routable IPv4/IPv6 and rejects malformed or reserved responses', () => {
  const context = loadClientContext('isPrivateNetworkAddress', 'getExternalProfileErrorMessage');

  for (const address of ['8.8.8.8', '1.1.1.1', '2001:4860:4860::8888', '::ffff:8.8.8.8']) {
    assert.equal(context.isPublicIpAddress(address), true, `${address} should be a public IP`);
  }
  for (const address of [
    '999.999.999.999', '01.1.1.1', '192.0.2.1', '203.0.113.9', '127.0.0.1', '::1', 'fc00::1',
    'fe80::1', 'ff02::1', '2001:db8::1', '2001:db8:::1', ':2001:4860:4860::8888', '2001:4860:4860::8888:', '1:2:3', 'not-an-ip',
    '::ffff:192.168.1.1',
  ]) {
    assert.equal(context.isPublicIpAddress(address), false, `${address} must not be accepted as a public IP`);
  }
});

test('external IP lookups try independent sources concurrently and prefer provider-enriched results', async () => {
  const requested = [];
  const state = {
    profileRequestId: 5,
    externalIpChecked: false,
    externalIp: null,
    externalProfileError: null,
    internetProvider: null,
    results: [],
  };
  const payloads = new Map([
    ['https://ipapi.co/json/', {
      ip: '8.8.8.8', city: 'Mountain View', region: 'California', country_name: 'United States', country_code: 'US', latitude: 37.386, longitude: -122.0838,
    }],
    ['https://ipwho.is/', { ip: '8.8.8.8', connection: { isp: 'Example ISP' } }],
    ['https://api.ipify.org?format=json', { ip: '1.1.1.1' }],
    ['https://api64.ipify.org?format=json', { ip: '1.1.1.1' }],
  ]);
  const context = loadClientContext('requestJson', 'refreshNetworkProfile', {
    state,
    isPublicIpAddress: (address) => ['8.8.8.8', '1.1.1.1'].includes(address),
    renderNetworkProfile: () => {},
    renderNetworkNotice: () => {},
    fetch: async (url) => {
      requested.push(url);
      return { ok: true, status: 200, json: async () => payloads.get(url) };
    },
  });

  await context.loadExternalNetworkInfo(5);

  assert.deepEqual(requested.sort(), ['https://ipapi.co/json/', 'https://ipwho.is/'].sort());
  assert.equal(state.externalIp, '8.8.8.8');
  assert.equal(state.internetProvider, 'Example ISP');
  assert.deepEqual(JSON.parse(JSON.stringify(state.approximateLocation)), {
    city: 'Mountain View', region: 'California', country: 'United States', countryCode: 'US', latitude: 37.386, longitude: -122.0838,
  });
  assert.equal(state.externalIpChecked, true);
  assert.equal(state.externalProfileError, null);
});

test('secondary ISP sources identify the provider when primary profiles return only an IP', async () => {
  const state = {
    profileRequestId: 6,
    externalIpChecked: false,
    externalIp: null,
    externalProfileError: null,
    internetProvider: null,
    results: [],
  };
  const requested = [];
  const profiles = new Map([
    ['https://ipapi.co/json/', { ip: '8.8.8.8' }],
    ['https://ipwho.is/', { ip: '8.8.8.8' }],
    ['https://ipinfo.io/json', { ip: '8.8.8.8' }],
    ['https://api.ipapi.is/', { ip: '8.8.8.8', isp: 'Example ISP' }],
  ]);
  const context = loadClientContext('requestJson', 'refreshNetworkProfile', {
    state,
    isPublicIpAddress: (address) => address === '8.8.8.8',
    renderNetworkProfile: () => {},
    renderNetworkNotice: () => {},
    fetch: async (url) => {
      requested.push(url);
      return { ok: true, status: 200, json: async () => profiles.get(url) };
    },
  });

  await context.loadExternalNetworkInfo(6);

  assert.equal(requested.length, 4);
  assert.equal(state.externalIp, '8.8.8.8');
  assert.equal(state.internetProvider, 'Example ISP');
  assert.equal(state.externalProfileError, null);
  assert.equal(state.externalIpChecked, true);
});

test('IP-only fallback preserves a found address and explains missing ISP data', async () => {
  const state = {
    profileRequestId: 7,
    externalIpChecked: false,
    externalIp: null,
    externalProfileError: null,
    internetProvider: null,
    results: [],
  };
  const requested = [];
  const context = loadClientContext('requestJson', 'refreshNetworkProfile', {
    state,
    isPublicIpAddress: (address) => address === '8.8.8.8',
    renderNetworkProfile: () => {},
    renderNetworkNotice: () => {},
    fetch: async (url) => {
      requested.push(url);
      if (url === 'https://api.ipify.org?format=json' || url === 'https://api64.ipify.org?format=json') {
        return { ok: true, status: 200, json: async () => ({ ip: '8.8.8.8' }) };
      }
      throw new TypeError('Failed to fetch');
    },
  });

  await context.loadExternalNetworkInfo(7);

  assert.equal(requested.length, 6);
  assert.equal(state.externalIp, '8.8.8.8');
  assert.equal(state.internetProvider, null);
  assert.equal(state.externalProfileError.code, 'ISP_UNAVAILABLE');
  assert.deepEqual(Array.from(state.externalProfileError.attempts, (attempt) => attempt.errorCode), ['NETWORK_ERROR', 'NETWORK_ERROR', 'NETWORK_ERROR', 'NETWORK_ERROR']);
  assert.equal(state.externalIpChecked, true);
});

test('external profile status note is connected to lookup results and localized error states', () => {
  const makeElement = () => ({
    hidden: false,
    textContent: '',
    title: '',
    innerHTML: '',
    disabled: false,
    removeAttribute(name) { delete this[name]; },
    classList: { toggle() {} },
  });
  const elements = {
    ispValue: makeElement(),
    externalIpValue: makeElement(),
    externalProfileNote: makeElement(),
    networkInterfaceValue: makeElement(),
    networkInterfaceDetails: makeElement(),
    systemDnsValue: makeElement(),
    upstreamDnsValue: makeElement(),
    refreshNetworkProfileButton: makeElement(),
  };
  const state = {
    language: 'en',
    appInfo: {},
    externalIpChecked: true,
    externalIp: null,
    externalProfileError: { code: 'LOOKUP_TIMEOUT', attempts: [] },
    internetProvider: null,
    networkProfile: null,
    profileLoading: false,
  };
  const context = loadClientContext('getExternalProfileErrorMessage', 'requestJson', {
    elements,
    state,
    window: { DNS_PULSE_VERSION: '' },
    t: (key) => key,
    escapeHtml: (value) => String(value),
    renderAppVersion: () => {},
    renderExternalIp: () => {},
    isPrivateNetworkAddress: () => false,
    getMetricFailureLabel: () => '',
  });

  context.renderNetworkProfile();
  assert.equal(elements.externalProfileNote.hidden, false);
  assert.equal(elements.externalProfileNote.textContent, 'externalProfileTimeoutNote');
  assert.equal(elements.externalProfileNote.title, 'LOOKUP_TIMEOUT');

  state.externalIp = '8.8.8.8';
  state.externalProfileError = { code: 'ISP_UNAVAILABLE', attempts: [{ source: 'ipapi.co', errorCode: 'PROVIDER_NOT_RETURNED' }] };
  context.renderNetworkProfile();
  assert.equal(elements.externalProfileNote.textContent, 'externalProviderUnavailableNote');
  assert.match(elements.externalProfileNote.title, /PROVIDER_NOT_RETURNED/);

  state.networkProfile = {
    systemDnsServers: [],
    upstreamResolver: { addresses: [] },
    networkInterface: {
      kind: 'cellular',
      name: 'WWAN',
      description: 'Yota LTE modem',
      radioTechnology: '4G / LTE',
      linkSpeed: '100 Mbps',
    },
  };
  context.renderNetworkProfile();
  assert.equal(elements.networkInterfaceValue.textContent, 'networkInterfaceCellular');
  assert.equal(elements.networkInterfaceDetails.textContent, 'WWAN · Yota LTE modem · 4G / LTE · 100 Mbps');
  assert.equal(elements.networkInterfaceDetails.hidden, false);
});

test('ping-only stream updates keep prior DNS data and stable server order', () => {
  const mergeTestResultSnapshots = loadClientFunction('mergeTestResultSnapshots', 'readStreamedTestResponse');
  const servers = [
    { name: 'Cloudflare', address: '1.1.1.1' },
    { name: 'New resolver', address: '192.0.2.53' },
  ];
  const previous = [{
    name: 'Cloudflare', address: '1.1.1.1', ip: '1.1.1.1', family: 4, error: null,
    ping: { tested: true, reachable: true, ms: 31 },
    dns: { tested: true, responded: true, ms: 18, rcode: 0 },
  }];
  const update = [{
    name: 'Cloudflare', address: '1.1.1.1', ip: '1.1.1.1', family: 4, error: null,
    ping: { tested: true, reachable: true, ms: 8 },
    dns: { tested: false, responded: false, ms: null },
  }];
  const merged = mergeTestResultSnapshots(servers, previous, update);

  assert.deepEqual(merged.map((result) => result.address), ['1.1.1.1', '192.0.2.53']);
  assert.equal(merged[0].ping.ms, 8);
  assert.equal(merged[0].dns.ms, 18);
  assert.equal(merged[1].ping.tested, false);
  assert.equal(merged[1].dns.tested, false);
});

test('DNS-only stream updates retain the existing ICMP measurements', () => {
  const mergeTestResultSnapshots = loadClientFunction('mergeTestResultSnapshots', 'readStreamedTestResponse');
  const servers = [{ name: 'Cloudflare', address: '1.1.1.1' }];
  const previous = [{
    name: 'Cloudflare', address: '1.1.1.1', ip: '1.1.1.1', family: 4,
    ping: { tested: true, reachable: true, ms: 7 },
    dns: { tested: true, responded: true, ms: 20 },
  }];
  const update = [{
    name: 'Cloudflare', address: '1.1.1.1', ip: '1.1.1.1', family: 4,
    ping: { tested: false, reachable: false, ms: null },
    dns: { tested: true, responded: true, ms: 12 },
  }];
  const merged = mergeTestResultSnapshots(servers, previous, update);

  assert.equal(merged[0].dns.ms, 12);
  assert.equal(merged[0].ping.ms, 7);
});

test('results can be sorted by ICMP ping in either direction with unavailable rows last', () => {
  const sortedResults = loadClientFunction('sortedResults', 'groupResultsByProvider', {
    state: { sorting: 'ping', sortDirection: 'asc' },
  });
  const sortedResultsDescending = loadClientFunction('sortedResults', 'groupResultsByProvider', {
    state: { sorting: 'ping', sortDirection: 'desc' },
  });
  const results = [
    { address: '1.1.1.1', ping: { tested: true, reachable: true, ms: 40 } },
    { address: '1.0.0.1', ping: { tested: true, reachable: true, ms: 8 } },
    { address: '192.0.2.1', ping: { tested: true, reachable: false, ms: null } },
  ];

  assert.deepEqual(Array.from(sortedResults(results), (result) => result.address), ['1.0.0.1', '1.1.1.1', '192.0.2.1']);
  assert.deepEqual(Array.from(sortedResultsDescending(results), (result) => result.address), ['1.1.1.1', '1.0.0.1', '192.0.2.1']);
});

test('profile watchdog changes unresolved fields to unavailable instead of leaving spinners', async () => {
  const profileState = {
    profileDeadlineTimer: null,
    profileRequestId: 3,
    networkProfile: null,
    externalIpChecked: false,
    externalIp: null,
    internetProvider: null,
    profileLoading: true,
  };
  let renders = 0;
  const armNetworkProfileDeadline = loadClientFunction('armNetworkProfileDeadline', 'loadNetworkProfile', {
    state: profileState,
    renderNetworkProfile: () => { renders += 1; },
  });

  armNetworkProfileDeadline(3, 25);
  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(profileState.networkProfile.error, true);
  assert.equal(profileState.externalIpChecked, true);
  assert.equal(profileState.profileLoading, false);
  assert.equal(profileState.profileDeadlineTimer, null);
  assert.equal(renders, 1);
});

test('profile completion deadline clears the timer and resolves every remaining field', () => {
  const timeoutToken = {};
  const clearedTimers = [];
  const profileState = {
    profileDeadlineTimer: timeoutToken,
    profileRequestId: 7,
    networkProfile: null,
    externalIpChecked: false,
    externalIp: 'stale-ip',
    internetProvider: 'stale-isp',
    profileLoading: true,
  };
  let renders = 0;
  const completeNetworkProfileLookups = loadClientFunction('completeNetworkProfileLookups', 'loadNetworkProfile', {
    state: profileState,
    clearNetworkProfileDeadline: (requestId) => {
      if (requestId !== profileState.profileRequestId) return;
      clearedTimers.push(profileState.profileDeadlineTimer);
      profileState.profileDeadlineTimer = null;
    },
    renderNetworkProfile: () => { renders += 1; },
  });

  completeNetworkProfileLookups(7);

  assert.equal(profileState.networkProfile.error, true);
  assert.equal(profileState.externalIpChecked, true);
  assert.equal(profileState.externalIp, null);
  assert.equal(profileState.internetProvider, null);
  assert.equal(profileState.profileLoading, false);
  assert.equal(profileState.profileDeadlineTimer, null);
  assert.deepEqual(clearedTimers, [timeoutToken]);
  assert.equal(renders, 1);
});

test('stale profile completion cannot clear or overwrite a newer request', () => {
  const timeoutToken = {};
  const profileState = {
    profileDeadlineTimer: timeoutToken,
    profileRequestId: 8,
    networkProfile: { systemDnsServers: ['1.1.1.1'] },
    externalIpChecked: true,
    externalIp: '203.0.113.7',
    internetProvider: 'Example ISP',
    profileLoading: true,
  };
  let renders = 0;
  const completeNetworkProfileLookups = loadClientFunction('completeNetworkProfileLookups', 'loadNetworkProfile', {
    state: profileState,
    clearNetworkProfileDeadline: () => assert.fail('a stale request must not clear the active timer'),
    renderNetworkProfile: () => { renders += 1; },
  });

  completeNetworkProfileLookups(7);

  assert.equal(profileState.profileDeadlineTimer, timeoutToken);
  assert.equal(profileState.networkProfile.systemDnsServers[0], '1.1.1.1');
  assert.equal(profileState.externalIp, '203.0.113.7');
  assert.equal(profileState.profileLoading, true);
  assert.equal(renders, 0);
});

test('streamed NDJSON results render in server order when chunks split between events', async () => {
  const readStreamedTestResponse = loadClientFunction('readStreamedTestResponse', 'runTest');
  const events = [
    { type: 'start', total: 2 },
    { type: 'result', index: 1, result: { address: '9.9.9.9' } },
    { type: 'result', index: 0, result: { address: '1.1.1.1' } },
    { type: 'done', durationMs: 42, checkedAt: '2026-12-13T00:00:00.000Z' },
  ];
  const payload = Buffer.from(`${events.map((event) => JSON.stringify(event)).join('\n')}\n`);
  const chunks = [payload.subarray(0, 19), payload.subarray(19, 53), payload.subarray(53)];
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  }));
  const progress = [];

  const result = await readStreamedTestResponse(response, 2, (partialResults) => {
    progress.push(Array.from(partialResults, (item) => item.address));
  });

  assert.deepEqual(Array.from(result.results, (item) => item.address), ['1.1.1.1', '9.9.9.9']);
  assert.deepEqual(progress, [['9.9.9.9'], ['1.1.1.1', '9.9.9.9']]);
  assert.equal(result.durationMs, 42);
});
