'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { quantile } = require('../lib/statistics');

const ROOT = path.join(__dirname, '..');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const INDEX_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const STYLE_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
const ADVANCED_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'advanced.js'), 'utf8');
const RELEASE_WORKFLOW_SOURCE = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'windows-release.yml'), 'utf8');
const DESKTOP_MAIN_SOURCE = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
const WINDOWS_SMOKE_SOURCE = fs.readFileSync(path.join(ROOT, 'scripts', 'smoke-windows.js'), 'utf8');

function loadClientChunk(startName, endName, extraGlobals = {}) {
  const findFunction = (name, from = 0) => {
    const markers = [`function ${name}(`, `async function ${name}(`]
      .map((marker) => APP_SOURCE.indexOf(marker, from))
      .filter((index) => index >= 0);
    return markers.length ? Math.min(...markers) : -1;
  };
  const start = findFunction(startName);
  const end = findFunction(endName, Math.max(0, start));
  assert.notEqual(start, -1, `Missing ${startName} in public/app.js`);
  assert.notEqual(end, -1, `Missing ${endName} after ${startName} in public/app.js`);

  const context = vm.createContext({
    AbortController,
    Event,
    Promise,
    setTimeout,
    clearTimeout,
    ...extraGlobals,
  });
  vm.runInContext(APP_SOURCE.slice(start, end), context, { filename: 'public/app.js' });
  return context;
}

test('the measurement-settings card is removed and DNS tests use fixed defaults in parallel', () => {
  assert.doesNotMatch(INDEX_SOURCE, /class="settings-panel|ПАРАМЕТРЫ ИЗМЕРЕНИЯ|id="settingsTitle|id="queryDomain"|id="recordType"|id="attempts"|id="timeoutMs"|id="testMode"|id="dnsTransportMode"|id="cacheProbe"|id="autoInterval"|id="settingsSummary"|id="resetSettingsButton"/);
  assert.doesNotMatch(STYLE_SOURCE, /\.settings-panel|\.settings-grid|\.setting-field|\.settings-summary/);
  assert.match(INDEX_SOURCE, /id="autoRunToggle"/);
  assert.match(APP_SOURCE, /const MAX_PARALLEL_SERVERS = 96/);
  assert.doesNotMatch(APP_SOURCE, /elements\.(queryDomain|recordType|attempts|timeoutMs|testMode|dnsTransportMode|cacheProbe|autoInterval|resetSettingsButton|settingsSummary)/);
  assert.match(APP_SOURCE, /transportMode: 'fallback'/);
  assert.doesNotMatch(APP_SOURCE, /warmup: true|warmupDns/);
  assert.match(APP_SOURCE, /cacheProbe: false/);
  assert.match(APP_SOURCE, /all selected DNS servers are checked in parallel/);

  const defaults = {
    domain: 'example.com',
    recordType: 'A',
    attempts: 1,
    timeoutMs: 2000,
    mode: 'both',
    concurrency: 96,
    transportMode: 'fallback',
    cacheProbe: false,
    intervalSeconds: 60,
    autoRun: true,
  };
  const context = loadClientChunk('readSettings', 'getTestSignature', {
    DEFAULT_SETTINGS: defaults,
    state: { autoRunIntervalSeconds: 60 },
    elements: { autoRunToggle: { checked: true } },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(context.readSettings())), defaults);
  assert.deepEqual(JSON.parse(JSON.stringify(context.readApiSettings())), {
    domain: 'example.com',
    recordType: 'A',
    attempts: 1,
    timeoutMs: 2000,
    mode: 'both',
    concurrency: 96,
    transportMode: 'fallback',
    cacheProbe: false,
  });
  context.elements.autoRunToggle.checked = false;
  assert.equal(context.readSettings().autoRun, false);
});

test('speed and network-profile helper text uses readable sizes and contrast', () => {
  const readableRules = [
    /\.hero-speed-geolocation-note \{[^}]*font-size: 11px/,
    /\.hero-speed-diagnostic-note \{[^}]*font-size: 11px/,
    /\.hero-speed-note \{[^}]*font-size: 11px/,
    /\.hero-speed-metric > small \{[^}]*font-size: 11px/,
    /\.network-profile-note \{[^}]*font-size: 11px/,
    /\.network-interface-details \{[^}]*font-size: 11px/,
    /\.network-interface-note \{[^}]*font-size: 11px/,
    /\.ip-field-label \{[^}]*font-size: 12px/,
  ];
  for (const rule of readableRules) assert.match(STYLE_SOURCE, rule);
  assert.match(STYLE_SOURCE, /\.hero-speed-geolocation-note \{[^}]*color: #53657f/);
  assert.match(STYLE_SOURCE, /\.network-interface-note \{[^}]*color: #53657f/);
});

test('legacy profiles cannot change hidden DNS test settings', () => {
  const savedSettings = [];
  const context = loadClientChunk('applySettingsProfile', 'setAutoRun', {
    state: { autoRunIntervalSeconds: 60 },
    elements: { autoRunToggle: { checked: true } },
    saveSettings: (options) => savedSettings.push(options),
  });

  context.applySettingsProfile({
    domain: 'other.example',
    recordType: 'MX',
    attempts: 5,
    timeoutMs: 5000,
    mode: 'dns',
    transportMode: 'independent',
    cacheProbe: true,
    autoRun: false,
    intervalSeconds: 30,
  });

  assert.equal(context.elements.autoRunToggle.checked, false);
  assert.equal(context.state.autoRunIntervalSeconds, 30);
  assert.deepEqual(JSON.parse(JSON.stringify(savedSettings)), [{ resetAutoTimer: true }]);
});

test('streamed DNS client timeout includes the default warm-up query and adaptive retries', () => {
  const context = loadClientChunk('getDnsTestRequestTimeoutMs', 'cancelCurrentTest');
  const settings = { mode: 'both', attempts: 1, timeoutMs: 2000, cacheProbe: false };
  const timeoutForSixtyFive = context.getDnsTestRequestTimeoutMs(65, settings);

  assert.equal(timeoutForSixtyFive, 65 * 45_150 + 30_000);
  assert.ok(timeoutForSixtyFive > 40_750, 'The request budget must include the default warm-up, adaptive timeout and retry bounds.');
  assert.equal(context.getDnsTestRequestTimeoutMs(1, { ...settings, mode: 'dns', cacheProbe: true }), 116_550);
  assert.match(APP_SOURCE, /x-dns-pulse-test-timeout-ms/);
  assert.match(APP_SOURCE, /armRequestTimeout\(Math\.max\(testTimeoutMs, serverTimeoutMs \+ 15_000\)\)/);
  assert.match(APP_SOURCE, /partialResultCount > 0 \? 'partial' : 'error'/);
});

test('provider search matches localized names, aliases, IPv4 and IPv6 with multi-term queries', () => {
  const context = loadClientChunk('normalizeProviderSearch', 'getVisibleProviders', {
    getProviderName: (provider) => provider.name,
  });
  const providers = [
    { id: 'cloudflare', name: 'Cloudflare', nameRu: 'Cloudflare', addresses: ['1.1.1.1'], addressesV6: ['2606:4700:4700::1111'] },
    { id: 'cafe', name: 'Café DNS', nameEn: 'Cafe DNS', addresses: ['203.0.113.2'] },
    { id: 'google', name: 'Google', addresses: ['8.8.8.8'] },
  ];

  assert.deepEqual(
    Array.from(context.filterProviders(providers, 'CLOUD 1.1.1.1', new Set(), false), (provider) => provider.id),
    ['cloudflare'],
  );
  assert.deepEqual(
    Array.from(context.filterProviders(providers, 'cafe', new Set(), false), (provider) => provider.id),
    ['cafe'],
  );
  assert.deepEqual(
    Array.from(context.filterProviders(providers, 'dns', new Set(['cafe']), true), (provider) => provider.id),
    ['cafe'],
  );
  assert.deepEqual(Array.from(context.filterProviders(providers, '', new Set(), true)), []);
});

test('bulk provider selection changes only the currently visible cards', () => {
  const providers = [{ id: 'alpha' }, { id: 'beta' }];
  const selected = new Set(['alpha', 'hidden-provider']);
  let saves = 0;
  let renders = 0;
  let updates = 0;
  let changes = 0;
  const context = loadClientChunk('toggleVisibleProviderSelection', 'getSelectedServers', {
    getVisibleProviders: () => providers,
    state: { selectedProviders: selected },
    saveServerSelection: () => { saves += 1; },
    renderProviders: () => { renders += 1; },
    updateSelectedCount: () => { updates += 1; },
    markSettingsChanged: () => {},
    window: { dispatchEvent: () => { changes += 1; } },
  });

  context.toggleVisibleProviderSelection();
  assert.deepEqual([...selected].sort(), ['alpha', 'beta', 'hidden-provider']);
  context.toggleVisibleProviderSelection();
  assert.deepEqual([...selected], ['hidden-provider']);
  assert.equal(saves, 2);
  assert.equal(renders, 2);
  assert.equal(updates, 2);
  assert.equal(changes, 2);
});

test('provider selection, favorites and custom DNS addresses are persisted and restored safely', () => {
  const providers = [
    { id: 'alpha', addresses: ['192.0.2.1'] },
    { id: 'beta', addresses: ['192.0.2.2'] },
  ];
  const storage = new Map([['dns-pulse-selection-test', JSON.stringify({
    selectedProviders: ['alpha', 'removed-provider'],
    favoriteProviders: ['beta', 'removed-provider'],
    customServers: ['192.0.2.9', '192.0.2.1', '192.0.2.9', 'x'.repeat(254)],
  })]]);
  const state = {
    selectedProviders: new Set(),
    favoriteProviders: new Set(),
    customServers: [],
  };
  const context = loadClientChunk('saveServerSelection', 'normalizeProviderSearch', {
    SERVER_SELECTION_STORAGE_KEY: 'dns-pulse-selection-test',
    PROVIDERS: providers,
    state,
    localStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
    },
  });

  context.restoreServerSelection();
  assert.deepEqual([...state.selectedProviders], ['alpha']);
  assert.deepEqual([...state.favoriteProviders], ['beta']);
  assert.deepEqual(Array.from(state.customServers, (server) => server.address), ['192.0.2.9']);
  assert.equal(state.customServers[0].resolving, true);

  state.customServers.push({ address: 'custom.example' });
  context.saveServerSelection();
  assert.deepEqual(JSON.parse(storage.get('dns-pulse-selection-test')), {
    selectedProviders: ['alpha'],
    favoriteProviders: ['beta'],
    customServers: ['192.0.2.9', 'custom.example'],
  });
});

test('DNS result cells expose separate UDP/TCP causes, error codes, RCODE and truncation details', () => {
  const labels = {
    diagStatusTimeout: 'Таймаут',
    diagStatusTcpConnectTimeout: 'Таймаут подключения TCP/53',
    diagStatusTcpResponseTimeout: 'TCP подключился, DNS-ответ не пришёл',
    diagStatusRefused: 'Соединение отклонено',
    diagStatusNetwork: 'Сеть недоступна',
    diagStatusHost: 'Узел недоступен',
    diagStatusAccess: 'Доступ запрещён',
    diagStatusNotFound: 'Утилита ping не найдена',
    diagStatusNameNotFound: 'Имя не найдено',
    diagStatusTemporaryDns: 'Временная ошибка системного DNS',
    diagStatusNoReply: 'Ответ не получен',
    diagStatusOther: 'Сетевая ошибка · {code}',
    diagStatusRcode: 'Ответ DNS: {rcode}',
    diagStatusTruncated: 'Ответ усечён: {time}',
    diagStatusReplyNoTime: 'Ответ получен',
    diagStatusUnavailable: 'Не запускался',
    dnsBothTimedOut: 'UDP/TCP · таймаут',
    dnsBothFailed: 'UDP/TCP · нет ответа',
    dnsBothFailedDetail: 'UDP/53: {udp}. TCP/53: {tcp}.',
    dnsTransportUdp: 'UDP/53',
    dnsTransportTcp: 'TCP/53',
    dnsRcodeDetail: 'DNS: {rcode} ({code})',
    dnsIndependentDetail: 'UDP: {udp} · TCP: {tcp}',
    dnsWarmupDetail: 'Warm-up: {result}',
    dnsRetryDetail: 'Retries after transient failures: {count}',
    dnsCacheCompareDetail: 'Cached: {hit} · unique query: {miss}',
    dnsReplyOutcomes: '{transport} sample outcomes: {outcomes}',
    metricP95: 'p95 {time} ms',
    metricJitter: 'spread {time} ms',
    dnsNoRecordDetail: 'NOERROR, but no records',
    dnsTruncatedFlag: 'флаг DNS TC=1',
    dnsTruncatedLabel: 'усечённый ответ',
    diagHintTruncated: 'Проверьте TCP/53',
    milliseconds: 'мс',
    answer: 'Ответ',
  };
  const context = loadClientChunk('getMetricFailureLabel', 'getDiagnosticConclusion', {
    state: { language: 'ru' },
    t: (key, values = {}) => String(labels[key] || key).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? '')),
    translateBackendError: (message) => message,
    formatMs: (value) => String(value),
    isDnsResolutionSuccess: (metric) => Boolean(metric?.responded && !metric.truncated && metric.rcode === 0 && metric.answerCount > 0),
    escapeHtml: (value) => String(value),
  });

  const failed = context.formatMetric({
    tested: true,
    responded: false,
    errorCode: 'TIMEOUT',
    error: 'UDP/53 timed out',
    tcpFallback: { responded: false, errorCode: 'TCP_CONNECT_TIMEOUT', error: 'TCP/53 connect timeout' },
  }, 'dns');
  assert.equal(failed.className, 'dns-failed');
  assert.match(failed.detailText, /UDP\/53: Таймаут \(TIMEOUT\)/);
  assert.match(failed.detailText, /TCP\/53: Таймаут подключения TCP\/53 \(TCP_CONNECT_TIMEOUT\)/);
  const renderedFailure = context.renderStackedCell([{ address: '1.1.1.1' }], () => failed);
  assert.match(renderedFailure, /<small class="result-stack-detail">UDP\/53:/);
  assert.match(renderedFailure, /TCP_CONNECT_TIMEOUT/);

  const rcode = context.formatMetric({
    tested: true,
    responded: true,
    transport: 'udp',
    ms: 14,
    rcode: 3,
    rcodeName: 'NXDOMAIN',
    errorCode: 'RCODE_3',
  }, 'dns');
  assert.match(rcode.detailText, /NXDOMAIN \(RCODE_3\)/);

  const truncated = context.formatMetric({
    tested: true,
    responded: true,
    transport: 'udp',
    ms: 8,
    rcode: 0,
    truncated: true,
  }, 'dns');
  assert.match(truncated.text, /усечённый ответ/);
  assert.match(truncated.detailText, /TC=1/);

  const tcpStatus = context.diagnosticProbeStatus({
    tested: true,
    responded: false,
    errorCode: 'TCP_RESPONSE_TIMEOUT',
    error: 'TCP/53: DNS reply timeout',
  }, 'dns');
  assert.match(tcpStatus.text, /TCP_RESPONSE_TIMEOUT/);
  assert.match(tcpStatus.text, /DNS-ответ не пришёл/);
});

test('DNS availability filters separate healthy replies from failed, truncated and error responses', () => {
  const context = loadClientChunk('matchesResultFilter', 'groupResultsByProvider', {
    isDnsResolutionSuccess: (metric) => Boolean(metric?.responded && !metric.truncated && metric.rcode === 0 && metric.answerCount !== 0),
  });
  const results = [
    { address: '192.0.2.1', dns: { tested: true, responded: true, rcode: 0 } },
    { address: '192.0.2.2', dns: { tested: true, responded: false } },
    { address: '192.0.2.3', dns: { tested: true, responded: true, rcode: 3 } },
    { address: '192.0.2.4', dns: { tested: true, responded: true, rcode: 0, truncated: true } },
    { address: '192.0.2.5', dns: { tested: false, responded: false } },
  ];

  assert.deepEqual(
    Array.from(context.filterResultRows(results, 'responding'), (result) => result.address),
    ['192.0.2.1'],
  );
  assert.deepEqual(
    Array.from(context.filterResultRows(results, 'no-response'), (result) => result.address),
    ['192.0.2.2', '192.0.2.3', '192.0.2.4'],
  );
  assert.equal(context.filterResultRows(results, 'all').length, results.length);
});

test('group result statuses distinguish actively checked and waiting rows from completed no-response results', () => {
  const context = loadClientChunk('getGroupedStatus', 'metricDetailText', {
    state: { isTesting: true },
    resultStatus: (result) => ({ className: result.statusClass || 'status-pending', label: result.statusLabel || 'Pending' }),
    t: (key, values = {}) => ({
      groupWaiting: 'Waiting to start · {checked}/{total}',
      groupRunning: 'Checking · {checked}/{total}',
      groupProgress: 'Checked {checked}/{total} · replies {responded}',
      groupNoResponse: 'No response · {responded}/{total}',
      groupResponses: 'Responded {responded}/{total}',
    }[key] || key).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? '')),
  });
  const pending = [
    { address: '192.0.2.1', dns: { tested: false }, ping: { tested: false } },
    { address: '192.0.2.2', dns: { tested: false }, ping: { tested: false } },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(context.getGroupedStatus(pending))), {
    className: 'status-pending',
    label: 'Checking · 0/2',
    title: '192.0.2.1: Pending\n192.0.2.2: Pending',
  });
  context.state.isTesting = false;
  assert.equal(context.getGroupedStatus(pending).label, 'Waiting to start · 0/2');
  context.state.isTesting = true;

  const partial = [
    { address: '192.0.2.1', dns: { tested: true, responded: false }, ping: { tested: true, reachable: false }, statusClass: 'status-offline' },
    { address: '192.0.2.2', dns: { tested: false }, ping: { tested: false } },
  ];
  assert.equal(context.getGroupedStatus(partial).label, 'Checked 1/2 · replies 0');
  assert.equal(context.getGroupedStatus(partial).className, 'status-partial');

  const completed = partial.map((result) => ({ ...result, dns: { tested: true, responded: false }, ping: { tested: true, reachable: false }, statusClass: 'status-offline' }));
  assert.equal(context.getGroupedStatus(completed).label, 'No response · 0/2');
});

test('DNS result statuses separate successful resolutions, final RCODE replies, and skipped routes', () => {
  const labels = {
    statusIpNotFound: 'IP not found',
    statusDnsTruncated: 'Truncated DNS response',
    statusDnsAvailable: 'DNS resolved',
    statusDnsNoRecord: 'DNS replied · no records',
    statusDnsMixed: 'DNS replied · measurements differ',
    statusDnsTransportMismatch: 'UDP and TCP DNS results differ',
    statusDnsNxDomain: 'DNS replied · name not found',
    statusDnsError: 'DNS replied · {error}',
    statusError: 'error',
    statusFamilySkipped: 'IP family unavailable · skipped',
    statusPingOnly: 'Ping only',
    statusPingAvailable: 'Ping available',
    statusNotChecked: 'Not tested',
    statusNoAnswer: 'No response',
    statusNoDnsReply: 'No DNS reply',
    statusNoPingReply: 'No ICMP reply',
  };
  const context = loadClientChunk('isDnsResolutionSuccess', 'sortedResults', {
    t: (key, values = {}) => String(labels[key] || key).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? '')),
  });
  const statusFor = (dns, extra = {}) => context.resultStatus({
    address: '192.0.2.1',
    dns: { tested: true, ...dns },
    ping: { tested: true, reachable: false },
    ...extra,
  });

  assert.equal(statusFor({ responded: true, resolutionSucceeded: true, rcode: 0, answerCount: 1 }).label, 'DNS resolved');
  assert.equal(statusFor({ responded: true, resolutionSucceeded: false, rcode: 3, rcodeName: 'NXDOMAIN' }).label, 'DNS replied · name not found');
  assert.equal(statusFor({ responded: true, resolutionSucceeded: false, rcode: 5, rcodeName: 'REFUSED' }).label, 'DNS replied · REFUSED');
  assert.equal(statusFor({ responded: true, resolutionSucceeded: false, rcode: 0, mixedResults: true }).label, 'DNS replied · measurements differ');
  assert.equal(statusFor({ responded: true, transportInconsistent: true }).label, 'UDP and TCP DNS results differ');
  assert.equal(context.isDnsResolutionSuccess({ responded: true, resolutionSucceeded: true, rcode: 3, answerCount: 1 }), false);
  assert.equal(context.isDnsResolutionSuccess({ responded: true, resolutionSucceeded: true, rcode: 0, answerCount: 0 }), false);
  assert.equal(statusFor({ responded: false, errorCode: 'TIMEOUT' }).label, 'No response');
  assert.equal(statusFor({ responded: false, skipped: true, errorCode: 'NO_ROUTE_FOR_FAMILY' }, { routeAvailable: false }).label, 'IP family unavailable · skipped');
});

test('independent UDP and TCP details, legacy warm-up results, retries and cache probes remain renderable', () => {
  const labels = {
    diagStatusTimeout: 'Timed out',
    diagStatusTcpConnectTimeout: 'TCP connection timed out',
    diagStatusTcpResponseTimeout: 'TCP response timed out',
    diagStatusRefused: 'Connection refused',
    diagStatusNetwork: 'Network unreachable',
    diagStatusHost: 'Host unreachable',
    diagStatusAccess: 'Access denied',
    diagStatusNotFound: 'ping utility not found',
    diagStatusNameNotFound: 'Name not found',
    diagStatusTemporaryDns: 'Temporary DNS error',
    diagStatusNoReply: 'No response',
    diagStatusOther: 'Network error · {code}',
    diagStatusRcode: 'DNS reply: {rcode}',
    diagStatusTruncated: 'Truncated · {time}',
    diagStatusReplyNoTime: 'Response received',
    diagStatusUnavailable: 'Not tested',
    dnsBothTimedOut: 'UDP/TCP timed out',
    dnsBothFailed: 'UDP/TCP failed',
    dnsBothFailedDetail: 'UDP: {udp} · TCP: {tcp}',
    dnsTransportUdp: 'UDP/53',
    dnsTransportTcp: 'TCP/53',
    dnsRcodeDetail: 'DNS: {rcode} ({code})',
    dnsIndependentDetail: 'UDP: {udp} · TCP: {tcp}',
    dnsWarmupDetail: 'Warm-up: {result}',
    dnsRetryDetail: 'Retries after transient failures: {count}',
    dnsCacheCompareDetail: 'Cached: {hit} · unique query: {miss}',
    dnsReplyOutcomes: '{transport} sample outcomes: {outcomes}',
    metricP95: 'p95 {time} ms',
    metricJitter: 'spread {time} ms',
    dnsNoRecordDetail: 'NOERROR, no records',
    statusDnsMixed: 'DNS replied · measurements differ',
    statusDnsTransportMismatch: 'UDP/TCP results differ',
    dnsTruncatedFlag: 'TC=1',
    dnsTruncatedLabel: 'truncated',
    milliseconds: 'ms',
    answer: 'Response',
    noReply: 'No reply',
  };
  const context = loadClientChunk('getMetricFailureLabel', 'getDiagnosticConclusion', {
    state: { language: 'en' },
    t: (key, values = {}) => String(labels[key] || key).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? '')),
    translateBackendError: (message) => message,
    formatMs: (value) => String(value),
    isDnsResolutionSuccess: (metric) => Boolean(metric?.responded && !metric.truncated && metric.rcode === 0 && metric.answerCount > 0),
  });
  const result = context.formatMetric({
    tested: true,
    transportMode: 'independent',
    transportChecks: {
      udp: { tested: true, responded: true, resolutionSucceeded: true, rcode: 0, answerCount: 1, ms: 12, minMs: 10, maxMs: 15, p95Ms: 15, replyOutcomes: { RESOLVED: 1, NXDOMAIN: 1 } },
      tcp: { tested: true, responded: false, resolutionSucceeded: false, errorCode: 'TCP_CONNECT_TIMEOUT', error: 'connect timed out' },
    },
    responded: true,
    resolutionSucceeded: true,
    rcode: 0,
    answerCount: 1,
    ms: 12,
    transport: 'udp',
    retryCount: 1,
    warmup: { attempted: true, responded: true, rcodeName: 'NOERROR', ms: 70 },
    cacheComparison: {
      cacheHit: { responded: true, resolutionSucceeded: true, rcode: 0, rcodeName: 'NOERROR', answerCount: 1, ms: 8 },
      cacheMiss: { responded: true, resolutionSucceeded: false, rcode: 3, rcodeName: 'NXDOMAIN', answerCount: 0, ms: 16 },
    },
  }, 'dns');

  assert.match(result.text, /UDP\/53: 12 ms/);
  assert.match(result.text, /TCP\/53: TCP connection timed out/);
  assert.match(result.detailText, /UDP: Response received/);
  assert.match(result.detailText, /TCP: TCP connection timed out/);
  assert.match(result.detailText, /p95 15 ms/);
  assert.match(result.detailText, /UDP\/53 sample outcomes: RESOLVED ×1, NXDOMAIN ×1/);
  assert.match(result.detailText, /Warm-up: NOERROR · 70 ms/);
  assert.match(result.detailText, /Retries after transient failures: 1/);
  assert.match(result.detailText, /Cached: 8 ms · unique query: NXDOMAIN/);
  assert.equal(result.className, 'dns-warning');
  const mixedNoRecord = { responded: true, resolutionSucceeded: false, mixedResults: true, rcode: 0, answerCount: 0 };
  assert.equal(context.getDnsTransportOutcome(mixedNoRecord), 'DNS replied · measurements differ');
  assert.equal(context.getDnsSummaryOutcome(mixedNoRecord), 'DNS replied · measurements differ');
});

test('CSV DNS outcomes preserve RCODE replies, transport status, and route skips', () => {
  const labels = {
    statusFamilySkipped: 'IP family skipped',
    statusDnsTruncated: 'Truncated DNS reply',
    statusDnsTransportMismatch: 'UDP/TCP results differ',
    statusDnsMixed: 'Mixed DNS results',
    statusDnsNxDomain: 'DNS replied · name not found',
    statusDnsError: 'DNS replied · {error}',
    statusDnsNoRecord: 'DNS replied · no records',
    statusDnsAvailable: 'DNS resolved',
  };
  const context = loadClientChunk('getDnsCsvOutcome', 'downloadCsv', {
    t: (key, values = {}) => key === 'statusDnsError' ? `DNS replied · ${values.error}` : (labels[key] || key),
    isDnsResolutionSuccess: (metric) => Boolean(metric?.responded && metric.resolutionSucceeded && !metric.mixedResults && !metric.transportInconsistent),
    getMetricFailureDisplay: (metric) => metric?.errorCode || 'No response',
    percentile: (values, percentage) => values.length ? values[percentage === 95 ? values.length - 1 : Math.floor(values.length / 2)] : null,
  });
  const independent = {
    tested: true,
    transportMode: 'independent',
    responded: true,
    resolutionSucceeded: false,
    transportInconsistent: true,
    transportChecks: {
      udp: { responded: true, rcode: 3, rcodeName: 'NXDOMAIN', resolutionSucceeded: false, ms: 8, samplesMs: [7, 8, 9], replyOutcomes: { NXDOMAIN: 1 } },
      tcp: { responded: true, rcode: 0, answerCount: 1, resolutionSucceeded: true, ms: 18, samplesMs: [17, 18, 19], replyOutcomes: { RESOLVED: 1 } },
    },
  };
  assert.equal(context.getDnsCsvOutcome(independent), 'UDP/TCP results differ');
  assert.equal(context.getDnsCsvTransportOutcome(independent, 'udp'), 'DNS replied · name not found');
  assert.equal(context.getDnsCsvTransportOutcome(independent, 'tcp'), 'DNS resolved');
  assert.equal(context.getDnsCsvTransportLatency(independent, 'udp', 50), 8);
  assert.equal(context.getDnsCsvTransportLatency(independent, 'udp', 95), 9);
  assert.equal(context.getDnsCsvTransportLatency(independent, 'tcp', 50), 18);
  assert.equal(context.getDnsCsvTransportLatency(independent, 'tcp', 95), 19);
  assert.equal(context.getDnsCsvSampleOutcomes(independent), 'UDP: NXDOMAIN ×1 | TCP: RESOLVED ×1');

  const fallback = {
    tested: true,
    responded: true,
    resolutionSucceeded: true,
    transport: 'tcp',
    rcode: 0,
    answerCount: 1,
    ms: 22,
    samplesMs: [20, 22, 24],
    replyOutcomes: { RESOLVED: 1 },
    udpFallback: { tested: true, responded: false, errorCode: 'TIMEOUT', replyOutcomes: { TIMEOUT: 1 } },
  };
  assert.equal(context.getDnsCsvTransportOutcome(fallback, 'udp'), 'TIMEOUT');
  assert.equal(context.getDnsCsvTransportLatency(fallback, 'tcp', 50), 22);
  assert.equal(context.getDnsCsvSampleOutcomes(fallback), 'UDP: TIMEOUT ×1 | TCP: RESOLVED ×1');
  assert.equal(context.getDnsCsvOutcome({ tested: true, responded: true, rcode: 2, rcodeName: 'SERVFAIL' }), 'DNS replied · SERVFAIL');
  assert.equal(context.getDnsCsvOutcome({ tested: true, skipped: true, errorCode: 'NO_ROUTE_FOR_FAMILY' }), 'IP family skipped');
});

test('diagnostics describe DNS replies separately from resolution and qualify shared-upstream evidence', () => {
  const context = loadClientChunk('getDiagnosticConclusion', 'renderDiagnosticHints', {
    t: (key) => key,
    isDnsResolutionSuccess: (metric) => Boolean(metric?.responded && !metric.truncated && metric.rcode === 0 && metric.answerCount > 0),
  });
  const data = {
    systemLookup: { responded: false },
    resolverPath: { possibleInterception: true },
    probes: [
      { udp: { responded: true, rcode: 2, rcodeName: 'SERVFAIL' }, tcp: { responded: true, rcode: 5, rcodeName: 'REFUSED' }, ping: { reachable: false } },
    ],
  };
  assert.equal(context.getDiagnosticConclusion(data), 'diagDnsReplyNoResolution');
  const hints = Array.from(context.getDiagnosticHints(data));
  assert.ok(hints.includes('diagHintDnsReplyNoResolution'));
  assert.ok(hints.includes('diagHintSharedResolver'));
  assert.ok(!hints.includes('diagHintNoDns'));
});

test('support reports retain resolution, mixed outcomes, and fallback details without leaking hidden query domains', () => {
  const resolutionContext = loadClientChunk('isDnsResolutionSuccess', 'sortedResults');
  const reportContext = loadClientChunk('summarizeReportMetric', 'buildDiagnosticReport', {
    isDnsResolutionSuccess: resolutionContext.isDnsResolutionSuccess,
  });
  const metric = {
    tested: true,
    responded: true,
    transport: 'tcp',
    transportMode: 'fallback',
    rcode: 0,
    answerCount: 1,
    ms: 20,
    samplesMs: [18, 20, 22],
    retryCount: 1,
    networkQueries: 4,
    effectiveTimeoutMs: 3000,
    replyOutcomes: { RESOLVED: 1 },
    answers: [{ name: 'example.test', type: 'A', ttl: 60, data: '192.0.2.9' }],
    udpFallback: {
      tested: true,
      responded: false,
      errorCode: 'TIMEOUT',
      reason: 'NO_UDP_RESPONSE',
      replyOutcomes: { TIMEOUT: 1 },
      answers: [],
    },
    transportChecks: {
      udp: { tested: true, responded: true, rcode: 0, answerCount: 1, answers: [{ name: 'example.test', type: 'A', data: '192.0.2.9' }] },
      tcp: { tested: true, responded: false, errorCode: 'TCP_CONNECT_TIMEOUT' },
    },
    cacheComparison: {
      domain: 'dnspulse-cache-probe.example.test',
      cacheHit: { responded: true, rcode: 0, answerCount: 1, ms: 5 },
      cacheMiss: { responded: true, rcode: 3, rcodeName: 'NXDOMAIN', answerCount: 0, ms: 15 },
    },
  };
  const summary = reportContext.summarizeReportMetric(metric, 'dns', true);

  assert.equal(summary.resolutionSucceeded, true);
  assert.deepEqual(summary.replyOutcomes, { RESOLVED: 1 });
  assert.equal(summary.udpFallback.errorCode, 'TIMEOUT');
  assert.equal(summary.udpFallback.reason, 'NO_UDP_RESPONSE');
  assert.equal(summary.transportChecks.tcp.errorCode, 'TCP_CONNECT_TIMEOUT');
  assert.equal(summary.answers[0].data, '192.0.2.9');
  assert.equal(summary.transportChecks.udp.answers[0].data, '192.0.2.9');
  assert.equal(summary.cacheComparison.domain, 'dnspulse-cache-probe.example.test');
  const privateSummary = reportContext.summarizeReportMetric(metric, 'dns', false);
  assert.equal(Object.hasOwn(privateSummary.cacheComparison, 'domain'), false);
  assert.equal(privateSummary.answers, undefined);
});

test('retry selection includes selected DNS nonresponders and transient transport failures, keeping unrelated result rows', () => {
  const selectedServers = [
    { name: 'Resolver A', address: '192.0.2.1' },
    { name: 'Resolver B', address: '192.0.2.2' },
    { name: 'Resolver C', address: '192.0.2.3' },
    { name: 'Resolver D', address: '192.0.2.4' },
    { name: 'Resolver E', address: '192.0.2.5' },
  ];
  const state = {
    isTesting: false,
    lastSettings: { mode: 'both' },
    results: [
      { address: '192.0.2.1', dns: { tested: true, responded: false } },
      { address: '192.0.2.2', dns: { tested: true, responded: true, rcode: 0 } },
      { address: '192.0.2.3', dns: { tested: true, responded: true, mixedResults: true, replyOutcomes: { RESOLVED: 1, TIMEOUT: 1 } } },
      { address: '192.0.2.4', dns: { tested: true, responded: true, mixedResults: true, replyOutcomes: { RESOLVED: 1, SERVFAIL: 1 } } },
      { address: '192.0.2.5', dns: {
        tested: true,
        responded: true,
        transportMode: 'independent',
        transportChecks: {
          udp: { tested: true, responded: true, rcode: 0, answerCount: 1 },
          tcp: { tested: true, responded: false, errorCode: 'TCP_CONNECT_TIMEOUT' },
        },
      } },
    ],
  };
  const retryContext = loadClientChunk('getRetryableServers', 'updateRetryFailedButton', {
    state,
    getSelectedServers: () => selectedServers,
  });
  assert.deepEqual(Array.from(retryContext.getRetryableServers(), (server) => server.address), ['192.0.2.1', '192.0.2.3', '192.0.2.5']);

  const mergeContext = loadClientChunk('mergeTestResultSnapshots', 'readStreamedTestResponse');
  const previous = [
    { name: 'Resolver A', address: '192.0.2.1', dns: { tested: true, responded: false }, ping: { tested: true, reachable: false } },
    { name: 'Resolver B', address: '192.0.2.2', dns: { tested: true, responded: true, ms: 20 }, ping: { tested: true, reachable: true, ms: 8 } },
  ];
  const retried = mergeContext.mergeRetryResultSnapshots(
    [selectedServers[0]],
    previous,
    [{ name: 'Resolver A', address: '192.0.2.1', dns: { tested: true, responded: true, ms: 7 } }],
  );
  assert.equal(retried.length, 2);
  assert.equal(retried[0].dns.responded, true);
  assert.equal(retried[0].dns.ms, 7);
  assert.equal(retried[1].dns.ms, 20);
});

test('manual cancellation aborts the request and rejects promptly even when the fetch is stuck', async () => {
  const state = { testCancelRequested: false };
  const context = loadClientChunk('createTestCancellationWatch', 'retryFailedServers', { state });
  const controller = new AbortController();
  const watch = context.createTestCancellationWatch(controller);
  const pending = Promise.race([new Promise(() => {}), watch.promise]);

  state.testCancelRequested = true;
  controller.abort();
  await assert.rejects(pending, /testCancelled/);
  watch.cleanup();
});

test('copy actions include DNS addresses and encrypted resolver endpoints', async () => {
  let copied = '';
  const toasts = [];
  const context = loadClientChunk('copyTextToClipboard', 'copyBestDnsAddress', {
    navigator: { clipboard: { writeText: async (value) => { copied = value; } } },
    showToast: (message) => toasts.push(message),
    t: (key) => key,
  });

  await context.copyTextToClipboard('1.1.1.1');
  assert.equal(copied, '1.1.1.1');
  await context.copyDnsEndpoint('https://freedns.controld.com/uncensored');
  assert.equal(copied, 'https://freedns.controld.com/uncensored');
  assert.deepEqual(toasts, ['dnsEndpointCopied']);
});

test('Control D provider details show copyable DoH/DoT endpoints and a DNS-only filtering caveat', () => {
  const providerDialogTitle = { textContent: '' };
  const providerDialogBody = { innerHTML: '' };
  const providerDialog = { open: false, showModal() { this.open = true; } };
  const context = loadClientChunk('openProviderDetails', 'markSettingsChanged', {
    state: { providerDialogProviderId: null, providerDialogCustomAddress: '' },
    elements: { providerDialogTitle, providerDialogBody, providerDialog },
    getProviderName: (provider) => provider.nameRu,
    escapeHtml: (value) => String(value),
    t: (key, values = {}) => {
      const text = {
        copyDnsEndpoint: 'Copy secure DNS endpoint {endpoint}',
        controlDUncensoredNote: 'May help with DNS-only filtering, not all DPI or IP blocks.',
      }[key] || key;
      return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] || ''));
    },
  });
  context.openProviderDetails({
    id: 'controld-uncensored',
    name: 'Control D · uncensored',
    nameRu: 'Control D · обход DNS-блокировок',
    addresses: ['76.76.2.5', '76.76.10.5'],
    dohUrl: 'https://freedns.controld.com/uncensored',
    dotHostname: 'uncensored.freedns.controld.com',
  });

  assert.match(providerDialogBody.innerHTML, /data-copy-endpoint="https:\/\/freedns\.controld\.com\/uncensored"/);
  assert.match(providerDialogBody.innerHTML, /data-copy-endpoint="uncensored\.freedns\.controld\.com"/);
  assert.match(providerDialogBody.innerHTML, /DNS-only filtering, not all DPI or IP blocks/);
  assert.equal(providerDialog.open, true);
});

test('mobile provider cards use one readable column and do not clamp server addresses', () => {
  assert.match(STYLE_SOURCE, /@media \(max-width: 640px\) \{[\s\S]*?\.provider-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  const addressStyles = STYLE_SOURCE.match(/\.provider-copy small\.provider-addresses \{([^}]+)\}/)?.[1] || '';
  assert.match(addressStyles, /display: block/);
  assert.match(addressStyles, /overflow: visible/);
  assert.doesNotMatch(addressStyles, /line-clamp/);
});

test('provider names use the tile width while favorite and info actions stack without squeezing the text', () => {
  assert.match(STYLE_SOURCE, /\.provider-card \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 20px; align-items: stretch;/);
  assert.match(STYLE_SOURCE, /\.provider-copy \{ grid-column: 1 \/ -1; grid-row: 2;/);
  assert.match(STYLE_SOURCE, /\.provider-actions \{ display: flex; flex-direction: column;/);
  assert.match(APP_SOURCE, /<div class="provider-actions">[\s\S]*?data-provider-favorite=/);
});

test('result table keeps server names readable and scrolls instead of collapsing columns', () => {
  const tableStyles = STYLE_SOURCE.match(/^\.results-table \{([^}]+)\}/m)?.[1] || '';
  assert.match(tableStyles, /min-width: 700px/);
  assert.match(tableStyles, /table-layout: fixed/);
  assert.match(INDEX_SOURCE, /<table class="results-table">/);
  assert.match(STYLE_SOURCE, /\.table-scroll \{[^}]*overflow-x: auto;/);
  assert.match(STYLE_SOURCE, /\.results-table th:nth-child\(1\), \.results-table td:nth-child\(1\) \{ width: 27%; \}/);
  assert.match(STYLE_SOURCE, /\.server-name-copy \{ min-width: 0; flex: 1 1 0;/);
  assert.match(STYLE_SOURCE, /\.latency-cell \.result-stack-item, \.ip-cell \.result-stack-item \{ white-space: normal; \}/);
  assert.match(STYLE_SOURCE, /@media \(max-width: 1120px\) \{[\s\S]*?\.workspace \{ grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(STYLE_SOURCE, /@media \(max-width: 640px\) \{[\s\S]*?\.results-table \{ min-width: 630px; \}/);
});

test('the hero contains a Speedtest-style speed-test control with separate ping, download, and upload results', () => {
  assert.match(INDEX_SOURCE, /id="heroSpeedTestButton"/);
  assert.match(INDEX_SOURCE, /id="heroSpeedResults"/);
  assert.match(INDEX_SOURCE, /id="heroSpeedServerSelect" data-speed-server-select/);
  assert.match(INDEX_SOURCE, /data-speed-location/);
  assert.match(INDEX_SOURCE, /data-speed-nearest/);
  assert.match(INDEX_SOURCE, /class="hero-sidebar"/);
  assert.match(INDEX_SOURCE, /<div class="hero-copy">[\s\S]*?<section class="hero-speed-card"[\s\S]*?<\/section>\s*<\/div>\s*<div class="hero-sidebar">/);
  assert.doesNotMatch(INDEX_SOURCE, /hero-speed-live/);
  assert.match(INDEX_SOURCE, /id="heroSpeedStatus"[^>]*role="status"/);
  assert.doesNotMatch(ADVANCED_SOURCE, /data-action="speed-test"/);
  assert.doesNotMatch(ADVANCED_SOURCE, /action === 'speed-test'/);
  assert.match(ADVANCED_SOURCE, /speedSettingsTitle/);
  assert.doesNotMatch(INDEX_SOURCE, /heroSpeedContext/);
  assert.match(INDEX_SOURCE, /data-i18n="speedPing"/);
  assert.match(INDEX_SOURCE, /data-i18n="speedDownload"/);
  assert.match(INDEX_SOURCE, /data-i18n="speedUpload"/);
  assert.match(ADVANCED_SOURCE, /document\.getElementById\('heroSpeedTestButton'\)[\s\S]*?runSpeedTest/);
  assert.match(ADVANCED_SOURCE, /result\.icmpPing/);
  assert.match(ADVANCED_SOURCE, /speedSelectedServer/);
  assert.match(APP_SOURCE, /speedSelectedServer: 'Сервер:/);
  assert.match(ADVANCED_SOURCE, /app\.t\?\.\(key, values\)/);
  assert.match(ADVANCED_SOURCE, /speedServerOptionDistance/);
  assert.match(ADVANCED_SOURCE, /data-speed-server-select/);
  assert.match(ADVANCED_SOURCE, /\/api\/speed-test\/servers/);
  assert.match(ADVANCED_SOURCE, /requestSpeedTestStream\(/);
  assert.match(ADVANCED_SOURCE, /\/api\/speed-test\/stream/);
  assert.match(ADVANCED_SOURCE, /data-speed-live/);
  assert.match(ADVANCED_SOURCE, /speed-live-selection-progress/);
  assert.match(ADVANCED_SOURCE, /speedSelectionProbeProgress/);
  assert.match(ADVANCED_SOURCE, /speed-live-svg/);
  assert.match(ADVANCED_SOURCE, /selectedServerId:/);
  assert.match(ADVANCED_SOURCE, /speedManualHint/);
  assert.match(STYLE_SOURCE, /\.hero-speed-run \{ position: relative; width: 76px; height: 76px;/);
  assert.match(STYLE_SOURCE, /\.speed-live-panel:empty \{ display: none; \}/);
  assert.doesNotMatch(STYLE_SOURCE, /\.hero-copy > \.hero-speed-live/);
  assert.match(STYLE_SOURCE, /@media \(max-width: 640px\) \{[\s\S]*?\.hero-speed-card \{ grid-template-columns: 66px/);
});

test('advanced shared translations receive interpolation values instead of blanking server details', () => {
  const start = ADVANCED_SOURCE.indexOf('  const tr = (key, values = {}) => {');
  const end = ADVANCED_SOURCE.indexOf('  const locale =', start);
  assert.ok(start >= 0 && end > start);
  const translatorSource = `${ADVANCED_SOURCE.slice(start, end)}\ntr`;
  const context = vm.createContext({
    TEXT: { ru: {}, en: {} },
    app: {
      getLanguage: () => 'en',
      t: (key, values = {}) => `${key}: {server} · {distance} km · HTTP {latency} ms`.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? '')),
    },
  });
  const translate = vm.runInContext(translatorSource, context);

  assert.equal(translate('speedServerOptionDistance', { server: 'Tokyo', distance: 985, latency: 42 }), 'speedServerOptionDistance: Tokyo · 985 km · HTTP 42 ms');
});

test('speed selectors label loading, empty and error states and never treat failed probes as available', () => {
  assert.match(ADVANCED_SOURCE, /state\.speedServers = \[\]/);
  assert.match(ADVANCED_SOURCE, /server\.available === true/);
  assert.match(ADVANCED_SOURCE, /state\.speedServersLoading\) catalogStatus = tr\('speedServersChecking'\)/);
  assert.match(ADVANCED_SOURCE, /state\.speedServersError\) catalogStatus = tr\('speedServersError'\)/);
  assert.match(ADVANCED_SOURCE, /state\.speedServersCheckedAt && !state\.speedServers\.length\) catalogStatus = tr\('speedServersEmpty'\)/);
  assert.match(ADVANCED_SOURCE, /select\.setAttribute\('aria-busy', String\(state\.speedServersLoading\)\)/);
  assert.match(ADVANCED_SOURCE, /state\.speedServers = \[\]?[\s\S]*?state\.speedServersCheckedAt = null/);
});

test('the speed panel exposes persisted test settings, repeat plans, comparisons, and client context', () => {
  for (const option of ['ipFamily', 'streamCount', 'maxDataMb', 'repeatCount', 'speedMode']) {
    assert.match(ADVANCED_SOURCE, new RegExp(`data-speed-option=\\"${option}\\"`));
  }
  for (const action of ['streams', 'families', 'servers']) {
    assert.match(ADVANCED_SOURCE, new RegExp(`data-action=\\"compare-speed-${action}\\"`));
    assert.match(ADVANCED_SOURCE, new RegExp(`action === 'compare-speed-${action}'`));
  }
  for (const key of ['speedRepeatPartial', 'speedCompareNeedsServers', 'speedEventLoopLag', 'pageHiddenDuring']) {
    assert.equal((ADVANCED_SOURCE.match(new RegExp(`\\b${key}:`, 'g')) || []).length, 2, `${key} should have RU and EN text`);
  }
  assert.match(ADVANCED_SOURCE, /function saveSpeedOptions\(/);
  assert.match(ADVANCED_SOURCE, /shouldPinServer/);
  assert.match(ADVANCED_SOURCE, /speedServersPromise/);
  assert.match(ADVANCED_SOURCE, /maxEventLoopLagMs = Math\.max/);
  assert.match(ADVANCED_SOURCE, /id="speedFullDuplex"/);
  assert.match(ADVANCED_SOURCE, /id="speedCustomServerUrl"/);
  assert.match(ADVANCED_SOURCE, /speedFamilyCommonServer/);
  assert.match(ADVANCED_SOURCE, /speedScheduleEnabled/);
  assert.match(ADVANCED_SOURCE, /renderSpeedTimeOfDayChart/);
  assert.match(ADVANCED_SOURCE, /speedConnectionTimings/);
  assert.match(ADVANCED_SOURCE, /speedServerCustom/);
  assert.match(ADVANCED_SOURCE, /const isCustom = result\.serverSelection === 'custom'/);
  assert.match(ADVANCED_SOURCE, /const diagnosticNote = tr\(isFallback \? 'speedDiagnosticFallback' : \(isCustom \? 'speedDiagnosticCustom'/);
  assert.match(APP_SOURCE, /speedDiagnosticCustom/);
});

test('Ping Lab exposes continuous ICMP/TCP probes, dual-stack, MTU, route and alert export controls', () => {
  for (const id of ['pingDuration', 'pingFamily', 'pingPacketSize', 'pingSourceAddress', 'pingCheckRateLimit', 'pingCheckMtu', 'pingIncludeTrace', 'pingAlertP95', 'pingAlertLoss', 'pingLabEvents']) {
    assert.match(ADVANCED_SOURCE, new RegExp(`id=\\"${id}\\"`));
  }
  for (const key of ['pingLossStreak', 'pingRouteChanged', 'pingTraceCaveat', 'pingAlertHigh', 'pingAlertRecovered']) {
    assert.equal((ADVANCED_SOURCE.match(new RegExp(`\\b${key}:`, 'g')) || []).length, 2, `${key} should have RU and EN text`);
  }
  assert.match(ADVANCED_SOURCE, /targets: selected/);
  assert.match(ADVANCED_SOURCE, /includeMtuSweep/);
  assert.match(ADVANCED_SOURCE, /function escapePingEventCsvCell/);
  assert.match(ADVANCED_SOURCE, /function describePingLabRoute/);
  const comparisonStart = ADVANCED_SOURCE.indexOf('  async function runSpeedComparison(');
  const comparisonEnd = ADVANCED_SOURCE.indexOf('  function renderMonitor(', comparisonStart);
  assert.ok(comparisonStart >= 0 && comparisonEnd > comparisonStart);
  const comparisonSource = ADVANCED_SOURCE.slice(comparisonStart, comparisonEnd);
  assert.match(comparisonSource, /\/api\/speed-test\/catalog/);
  assert.doesNotMatch(comparisonSource, /loadSpeedTestServers/);
  assert.match(ADVANCED_SOURCE, /speedComparisonTrafficBudget/);
  assert.match(ADVANCED_SOURCE, /totalTrafficBudgetBytes/);
});

test('browser speed diagnostics preserve initial visibility and ignore hidden-tab time when measuring event-loop lag', () => {
  let now = 1000;
  let tick;
  const listeners = new Map();
  const document = {
    hidden: true,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
  };
  const start = ADVANCED_SOURCE.indexOf('  function startBrowserSpeedDiagnostics(');
  const end = ADVANCED_SOURCE.indexOf('  function aggregateSpeedResults(', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({
    document,
    navigator: { hardwareConcurrency: 8, deviceMemory: 16 },
    performance: { now: () => now },
    setInterval: (callback, intervalMs) => { assert.equal(intervalMs, 250); tick = callback; return 1; },
    clearInterval: () => {},
  });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });

  const stopInitiallyHidden = context.startBrowserSpeedDiagnostics();
  document.hidden = false;
  const initiallyHidden = stopInitiallyHidden();
  assert.equal(initiallyHidden.startedHidden, true);
  assert.equal(initiallyHidden.hiddenDuring, true);

  const stopVisible = context.startBrowserSpeedDiagnostics();
  document.hidden = true;
  now = 5000;
  listeners.get('visibilitychange')();
  now = 9000;
  tick();
  document.hidden = false;
  now = 9001;
  listeners.get('visibilitychange')();
  now = 9251;
  tick();
  const afterBackgroundInterval = stopVisible();
  assert.equal(afterBackgroundInterval.startedHidden, false);
  assert.equal(afterBackgroundInterval.hiddenDuring, true);
  assert.equal(afterBackgroundInterval.maxEventLoopLagMs, 0);
});

test('Ping Lab target catalog includes the selected DNS node even after the system-target list', () => {
  const start = ADVANCED_SOURCE.indexOf('  function getPingLabCatalog(');
  const end = ADVANCED_SOURCE.indexOf('  function renderPingTargets(', start);
  assert.ok(start >= 0 && end > start);
  const selectedResolvers = Array.from({ length: 96 }, (_, index) => ({ name: `Selected ${index}`, address: `192.0.2.${index + 1}` }));
  const context = vm.createContext({
    state: { pingLab: { catalog: Array.from({ length: 12 }, (_, index) => ({ address: `198.51.100.${index + 1}`, kind: 'reference' })) } },
    app: { getSelectedServers: () => selectedResolvers },
  });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  const targets = context.getPingLabCatalog();
  assert.equal(targets.length, 108);
  assert.ok(targets.some((target) => target.address === '192.0.2.96' && target.kind === 'selected-resolver'));
});

test('Ping Lab alerts use the rolling 60-sample P95/loss window and report recovery', () => {
  const start = ADVANCED_SOURCE.indexOf('  function evaluatePingLabAlert(');
  const end = ADVANCED_SOURCE.indexOf('  function handlePingLabSample(', start);
  assert.ok(start >= 0 && end > start);
  const state = { pingLab: { alertP95Ms: 50, alertLossPercent: 10, alertStates: {} } };
  const events = [];
  const percentile = (values, p) => quantile(values, p / 100);
  const context = vm.createContext({
    state,
    percentile,
    number: (value) => String(value),
    tr: (key) => key,
    makePingLabEvent: (...event) => events.push(event),
  });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  const highLatency = Array.from({ length: 60 }, (_, index) => ({ received: true, ms: index < 50 ? 20 : 120 }));
  context.evaluatePingLabAlert('gateway-auto', 'Gateway', highLatency);
  context.evaluatePingLabAlert('gateway-auto', 'Gateway', highLatency);
  assert.equal(events.length, 1, 'A continuing alert should not create duplicate transitions.');
  assert.equal(events[0][1], 'pingAlertHigh');
  context.evaluatePingLabAlert('gateway-auto', 'Gateway', Array.from({ length: 60 }, () => ({ received: true, ms: 20 })));
  assert.equal(events.length, 2);
  assert.equal(events[1][1], 'pingAlertRecovered');

  state.pingLab.alertStates = {};
  const highLoss = Array.from({ length: 60 }, (_, index) => ({ received: index >= 7, ms: index >= 7 ? 20 : null }));
  context.evaluatePingLabAlert('gateway-auto', 'Gateway', highLoss);
  assert.equal(events.length, 3);
  assert.ok(events[2][2].includes('11.666'));
  state.pingLab.alertStates = {};
  context.evaluatePingLabAlert('gateway-auto', 'Gateway', [
    ...Array.from({ length: 5 }, () => ({ received: true, ms: 500 })),
    ...Array.from({ length: 60 }, () => ({ received: true, ms: 20 })),
  ]);
  assert.equal(events.length, 3, 'Samples older than the rolling 60-point window must not trigger an alert.');
});

test('Ping Lab CSV cells neutralize spreadsheet formulas and encode quotes', () => {
  const start = ADVANCED_SOURCE.indexOf('  function escapePingEventCsvCell(');
  const end = ADVANCED_SOURCE.indexOf('  function exportPingLabEvents(', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({});
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  assert.equal(context.escapePingEventCsvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(context.escapePingEventCsvCell('  @SUM(1,2)'), '"\'  @SUM(1,2)"');
  assert.equal(context.escapePingEventCsvCell('DNS, resolver'), '"DNS, resolver"');
});

test('speed repeats aggregate medians, ranges, payloads, and diagnostics without inheriting failed-transfer errors', () => {
  const median = (values) => {
    const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const start = ADVANCED_SOURCE.indexOf('  function confidenceInterval95(');
  const end = ADVANCED_SOURCE.indexOf('  function makeSpeedTestBody(', start);
  assert.ok(start >= 0 && end > start);
  const percentile = (values, p) => quantile(values, p / 100);
  const context = vm.createContext({ median, percentile, state: { speedDataLimitMb: 25 } });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  const passes = [
    { latencyMs: 30, downloadMbps: null, uploadMbps: 10, downloadBytes: 0, uploadBytes: 50, totalDataBytes: 100, dataLimitBytes: 25, icmpPing: { ms: 4, reachable: true }, serverCpuPercent: 10, clientDiagnostics: { hiddenDuring: false, maxEventLoopLagMs: 20 }, download: { ok: false, error: 'NETWORK_ERROR', bytes: 0, completedStreams: 0, streams: 1, targetBytes: 100 }, upload: { ok: true, error: null, bytes: 50, completedStreams: 1, streams: 1, targetBytes: 50 }, latency: { underDownloadLoad: { ms: 60 }, underUploadLoad: { ms: 70 }, afterLoad: { ms: 40 } } },
    { latencyMs: 50, downloadMbps: 20, uploadMbps: 20, downloadBytes: 200, uploadBytes: 100, totalDataBytes: 350, dataLimitBytes: 25, icmpPing: { ms: 6, reachable: true }, serverCpuPercent: 30, clientDiagnostics: { hiddenDuring: false, maxEventLoopLagMs: 120 }, download: { ok: true, error: null, bytes: 200, completedStreams: 1, streams: 1, targetBytes: 200 }, upload: { ok: true, error: null, bytes: 100, completedStreams: 1, streams: 1, targetBytes: 100 }, latency: { underDownloadLoad: { ms: 80 }, underUploadLoad: { ms: 90 }, afterLoad: { ms: 50 } } },
    { latencyMs: 70, downloadMbps: 40, uploadMbps: 30, downloadBytes: 300, uploadBytes: 150, totalDataBytes: 500, dataLimitBytes: 25, icmpPing: { ms: 8, reachable: true }, serverCpuPercent: 50, clientDiagnostics: { hiddenDuring: true, maxEventLoopLagMs: 220 }, download: { ok: true, error: 'PARTIAL_TRANSFER', bytes: 300, completedStreams: 1, streams: 2, targetBytes: 400 }, upload: { ok: true, error: null, bytes: 150, completedStreams: 1, streams: 1, targetBytes: 150 }, latency: { underDownloadLoad: { ms: 100 }, underUploadLoad: { ms: 110 }, afterLoad: { ms: 60 } } },
  ];
  const result = context.aggregateSpeedResults(passes);

  assert.equal(result.downloadMbps, 30);
  const downloadRange = JSON.parse(JSON.stringify(result.repeatRange.download));
  downloadRange.ci95.low = Number(downloadRange.ci95.low.toFixed(1));
  downloadRange.ci95.high = Number(downloadRange.ci95.high.toFixed(1));
  assert.deepEqual(downloadRange, {
    min: 20,
    max: 40,
    median: 30,
    p10: 22,
    p90: 38,
    ci95: { low: 10.4, high: 49.6, n: 2, method: 'normal-approximation' },
    sampleCount: 2,
  });
  assert.equal(result.download.error, 'PARTIAL_TRANSFER');
  assert.equal(result.uploadMbps, 20);
  assert.equal(result.latencyMs, 50);
  assert.equal(result.downloadBytes, 500);
  assert.equal(result.uploadBytes, 300);
  assert.equal(result.totalDataBytes, 950);
  assert.equal(result.dataLimitBytes, 25_000_000);
  assert.ok(result.totalDataBytes <= result.dataLimitBytes);
  assert.equal(result.serverCpuPercent, 30);
  assert.equal(result.clientDiagnostics.hiddenDuring, true);
  assert.equal(result.clientDiagnostics.maxEventLoopLagMs, 220);
});

test('the network profile distinguishes the PC adapter from router-reported WAN data', () => {
  assert.match(INDEX_SOURCE, /id="networkInterfaceValue"/);
  assert.match(INDEX_SOURCE, /Wi‑Fi\/Ethernet до роутера не раскрывает тип его WAN/);
  assert.match(INDEX_SOURCE, /TR-064 API/);
  assert.match(INDEX_SOURCE, /id="queryRouterProfileButton"/);
  assert.match(APP_SOURCE, /networkInterfaceValue\.textContent/);
  assert.match(APP_SOURCE, /wifi: 'networkInterfaceWifi'/);
  assert.match(APP_SOURCE, /data-open-secure-dns/);
  assert.match(ADVANCED_SOURCE, /data-open-secure-dns/);
});

test('network-route monitoring detects route removal as well as route replacement', () => {
  const state = { networkRouteSignature: null, networkRouteChangePending: false };
  const context = loadClientChunk('getNetworkRouteSignature', 'formatNetworkInterfaceMetadata', { state });
  context.trackNetworkRouteChange({ routes: { ipv4: [{ family: 4, interfaceName: 'eth0', gateway: '192.168.1.1', metric: 10 }], ipv6: [] } });
  assert.equal(state.networkRouteChangePending, false);
  context.trackNetworkRouteChange({ routes: { ipv4: [], ipv6: [] } });
  assert.equal(state.networkRouteChangePending, true);
});

test('the CSV cell encoder neutralizes spreadsheet formulas while preserving CSV quoting and numbers', () => {
  const context = loadClientChunk('escapeCsvCell', 'downloadCsv');
  assert.equal(context.escapeCsvCell('=HYPERLINK("x";"y")'), '"\'=HYPERLINK(""x"";""y"")"');
  assert.equal(context.escapeCsvCell('\t@SUM(1,2)'), '"\'\t@SUM(1,2)"');
  assert.equal(context.escapeCsvCell(-2.5), '"-2.5"');
  assert.equal(context.escapeCsvCell('DNS; resolver'), '"DNS; resolver"');
});

test('the new provider search, favorite, retry, copy and cancel controls exist in the interface', () => {
  for (const id of ['providerSearch', 'favoritesFilterButton', 'providerFilterCount', 'cancelTestButton', 'copyBestDnsButton', 'retryFailedButton']) {
    assert.match(INDEX_SOURCE, new RegExp(`\\bid="${id}"`), `Missing UI control: ${id}`);
  }
  assert.match(INDEX_SOURCE, /data-result-filter="responding"/);
  assert.match(INDEX_SOURCE, /data-result-filter="no-response"/);
  assert.match(APP_SOURCE, /data-copy-address="\$\{escapeHtml\(address\)\}"/);
});

test('the UI provides localized explanations for IP lookup and common network error codes', () => {
  for (const key of [
    'errorGuideIpLookupCodes', 'errorGuideIpSourceCodes', 'errorGuideResolverCodes',
    'errorGuideTimeout', 'errorGuideTcpTimeouts', 'errorGuideRcode', 'errorGuideTruncated',
  ]) {
    const definitions = APP_SOURCE.match(new RegExp(`\\b${key}:`, 'g')) || [];
    assert.equal(definitions.length, 2, `${key} should be defined in Russian and English`);
    assert.match(INDEX_SOURCE, new RegExp(`data-i18n="${key}"`), `Missing glossary entry: ${key}`);
  }
  assert.match(INDEX_SOURCE, /<code>ETIMEDOUT \/ NETWORK_ERROR \/ HTTP_\* \/ INVALID_RESPONSE/);
  assert.match(INDEX_SOURCE, /<code>RCODE_0–RCODE_5<\/code>/);
});

test('Windows stable releases publish automatically after successful builds on every branch push', () => {
  assert.match(RELEASE_WORKFLOW_SOURCE, /push:\s*\n\s*branches:\s*\n\s*-\s*'\*\*'/);
  assert.match(RELEASE_WORKFLOW_SOURCE, /workflow_dispatch:/);
  assert.match(RELEASE_WORKFLOW_SOURCE, /GITHUB_RUN_NUMBER/);
  assert.match(RELEASE_WORKFLOW_SOURCE, /gh release create/);
  assert.doesNotMatch(RELEASE_WORKFLOW_SOURCE, /github\.ref\s*==\s*'refs\/heads\/main'|inputs\.publish_release/);
});

test('Windows smoke allows a bounded two-minute initial DNS scan on hosted runners', () => {
  assert.match(DESKTOP_MAIN_SOURCE, /const testDeadline = Date\.now\(\) \+ 120000;/);
  assert.match(WINDOWS_SMOKE_SOURCE, /const STARTUP_TIMEOUT_MS = 180_000;/);
  assert.match(WINDOWS_SMOKE_SOURCE, /provider rows were visible/);
});
