'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const INDEX_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const STYLE_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
const ADVANCED_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'advanced.js'), 'utf8');
const RELEASE_WORKFLOW_SOURCE = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'windows-release.yml'), 'utf8');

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
  const context = loadClientChunk('matchesResultFilter', 'groupResultsByProvider');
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

test('retry selection includes only selected DNS nonresponders and keeps unrelated result rows', () => {
  const selectedServers = [
    { name: 'Resolver A', address: '192.0.2.1' },
    { name: 'Resolver B', address: '192.0.2.2' },
  ];
  const state = {
    isTesting: false,
    lastSettings: { mode: 'both' },
    results: [
      { address: '192.0.2.1', dns: { tested: true, responded: false } },
      { address: '192.0.2.2', dns: { tested: true, responded: true, rcode: 0 } },
      { address: '192.0.2.3', dns: { tested: true, responded: false } },
      { address: '192.0.2.4', dns: { tested: false, responded: false } },
    ],
  };
  const retryContext = loadClientChunk('getRetryableServers', 'updateRetryFailedButton', {
    state,
    getSelectedServers: () => selectedServers,
  });
  assert.deepEqual(Array.from(retryContext.getRetryableServers(), (server) => server.address), ['192.0.2.1']);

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
  assert.match(INDEX_SOURCE, /data-i18n="speedPing"/);
  assert.match(INDEX_SOURCE, /data-i18n="speedDownload"/);
  assert.match(INDEX_SOURCE, /data-i18n="speedUpload"/);
  assert.match(ADVANCED_SOURCE, /document\.getElementById\('heroSpeedTestButton'\)[\s\S]*?runSpeedTest/);
  assert.match(ADVANCED_SOURCE, /result\.icmpPing/);
  assert.match(ADVANCED_SOURCE, /speedSelectedServer/);
  assert.match(APP_SOURCE, /speedSelectedServer: 'Сервер:/);
  assert.match(ADVANCED_SOURCE, /app\.t\?\.\(key\)/);
  assert.match(ADVANCED_SOURCE, /data-speed-server-select/);
  assert.match(ADVANCED_SOURCE, /\/api\/speed-test\/servers/);
  assert.match(ADVANCED_SOURCE, /selectedServerId:/);
  assert.match(ADVANCED_SOURCE, /speedManualHint/);
  assert.match(STYLE_SOURCE, /\.hero-speed-run \{ position: relative; width: 76px; height: 76px;/);
  assert.match(STYLE_SOURCE, /@media \(max-width: 640px\) \{[\s\S]*?\.hero-speed-card \{ grid-template-columns: 66px/);
});

test('the network profile labels the PC adapter separately from modem-dependent WAN and cell data', () => {
  assert.match(INDEX_SOURCE, /id="networkInterfaceValue"/);
  assert.match(INDEX_SOURCE, /GPON\/XPON WAN[\s\S]*?данные вышки/);
  assert.match(APP_SOURCE, /networkInterfaceValue\.textContent/);
  assert.match(APP_SOURCE, /wifi: 'networkInterfaceWifi'/);
  assert.match(APP_SOURCE, /data-open-secure-dns/);
  assert.match(ADVANCED_SOURCE, /data-open-secure-dns/);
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
