'use strict';

const PROVIDERS = [
  { id: 'cloudflare', name: 'Cloudflare', short: 'CF', className: 'cloudflare', addresses: ['1.1.1.1', '1.0.0.1'] },
  { id: 'google', name: 'Google', short: 'G', className: 'google', addresses: ['8.8.8.8', '8.8.4.4'] },
  { id: 'quad9', name: 'Quad9', short: 'Q9', className: 'quad9', addresses: ['9.9.9.9', '149.112.112.112'] },
  { id: 'opendns', name: 'OpenDNS', short: 'OD', className: 'opendns', addresses: ['208.67.222.222', '208.67.220.220'] },
  { id: 'adguard', name: 'AdGuard', short: 'AG', className: 'adguard', addresses: ['94.140.14.14', '94.140.15.15'] },
  { id: 'yandex', name: 'Яндекс DNS', short: 'Я', className: 'yandex', addresses: ['77.88.8.8', '77.88.8.1'] },
  { id: 'cleanbrowsing', name: 'CleanBrowsing', short: 'CB', className: 'cleanbrowsing', addresses: ['185.228.168.9', '185.228.169.9'] },
  { id: 'comodo', name: 'Comodo', short: 'CS', className: 'comodo', addresses: ['8.26.56.26', '8.20.247.20'] },
];

const state = {
  selectedProviders: new Set(PROVIDERS.map((provider) => provider.id)),
  customServers: [],
  results: [],
  sorting: 'dns',
  isTesting: false,
  autoTimer: null,
  toastTimer: null,
};

const elements = {
  providerList: document.getElementById('providerList'),
  selectedCount: document.getElementById('selectedCount'),
  selectAllButton: document.getElementById('selectAllButton'),
  customInput: document.getElementById('customInput'),
  addCustomButton: document.getElementById('addCustomButton'),
  customTags: document.getElementById('customTags'),
  runTestButton: document.getElementById('runTestButton'),
  runTestLabel: document.querySelector('.run-button-label'),
  autoRunToggle: document.getElementById('autoRunToggle'),
  scanIndicator: document.getElementById('scanIndicator'),
  scanStatus: document.getElementById('scanStatus'),
  scanDuration: document.getElementById('scanDuration'),
  localIpList: document.getElementById('localIpList'),
  localHostname: document.getElementById('localHostname'),
  lastUpdated: document.getElementById('lastUpdated'),
  respondedStat: document.getElementById('respondedStat'),
  respondedTotal: document.querySelector('.stat-blue .stat-unit'),
  bestDnsStat: document.getElementById('bestDnsStat'),
  bestDnsName: document.getElementById('bestDnsName'),
  bestPingStat: document.getElementById('bestPingStat'),
  bestPingName: document.getElementById('bestPingName'),
  averageDnsStat: document.getElementById('averageDnsStat'),
  latencyChart: document.getElementById('latencyChart'),
  resultsBody: document.getElementById('resultsBody'),
  tableDescription: document.getElementById('tableDescription'),
  sortButton: document.getElementById('sortButton'),
  exportButton: document.getElementById('exportButton'),
  toast: document.getElementById('toast'),
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function getSelectedServers() {
  const servers = [];
  for (const provider of PROVIDERS) {
    if (!state.selectedProviders.has(provider.id)) continue;
    for (const address of provider.addresses) servers.push({ name: provider.name, address });
  }
  for (const item of state.customServers) servers.push({ name: item.name, address: item.address });
  const seen = new Set();
  return servers.filter((server) => {
    const key = server.address.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renderProviders() {
  elements.providerList.innerHTML = PROVIDERS.map((provider) => {
    const selected = state.selectedProviders.has(provider.id);
    return `<div class="provider-card${selected ? ' is-selected' : ''}">
      <label class="provider-label" for="provider-${provider.id}">
        <input id="provider-${provider.id}" type="checkbox" data-provider="${provider.id}" ${selected ? 'checked' : ''}>
        <span class="provider-check" aria-hidden="true"></span>
        <span class="provider-monogram provider-${provider.className}">${escapeHtml(provider.short)}</span>
        <span class="provider-copy"><strong>${escapeHtml(provider.name)}</strong><small>${provider.addresses.map(escapeHtml).join(' · ')}</small></span>
        <span class="provider-count">${provider.addresses.length}</span>
      </label>
    </div>`;
  }).join('');

  elements.providerList.querySelectorAll('input[data-provider]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedProviders.add(checkbox.dataset.provider);
      else state.selectedProviders.delete(checkbox.dataset.provider);
      checkbox.closest('.provider-card').classList.toggle('is-selected', checkbox.checked);
      updateSelectedCount();
      markSettingsChanged();
    });
  });
}

function renderCustomTags() {
  elements.customTags.innerHTML = state.customServers.map((item, index) => {
    const hint = item.resolving ? 'определяем IP…' : (item.ip ? `→ ${item.ip}` : (item.error ? 'IP не найден' : 'добавлен'));
    const hasError = Boolean(item.error);
    return `<span class="custom-tag" title="${escapeHtml(item.address)}${item.ip ? ` → ${escapeHtml(item.ip)}` : ''}">
      <span class="custom-tag-text">${escapeHtml(item.address)}</span>
      <small${hasError ? ' class="dns-error"' : ''}>${escapeHtml(hint)}</small>
      <button class="remove-tag" type="button" data-remove-custom="${index}" aria-label="Удалить ${escapeHtml(item.address)}" title="Удалить">×</button>
    </span>`;
  }).join('');
  elements.customTags.querySelectorAll('[data-remove-custom]').forEach((button) => {
    button.addEventListener('click', () => {
      state.customServers.splice(Number(button.dataset.removeCustom), 1);
      renderCustomTags();
      updateSelectedCount();
      markSettingsChanged();
    });
  });
}

function updateSelectedCount() {
  const count = getSelectedServers().length;
  const exceedsLimit = count > 32;
  elements.selectedCount.textContent = `${count} ${pluralize(count, 'адрес', 'адреса', 'адресов')} выбрано`;
  elements.tableDescription.textContent = `Выбрано ${count} ${pluralize(count, 'DNS-адрес', 'DNS-адреса', 'DNS-адресов')}`;
  elements.runTestButton.disabled = count === 0 || exceedsLimit || state.isTesting;
  if (!state.isTesting) {
    elements.runTestLabel.textContent = count === 0 ? 'Выберите серверы' : (exceedsLimit ? 'Лимит — 32 адреса' : 'Проверить серверы');
  }
  elements.selectAllButton.textContent = state.selectedProviders.size === PROVIDERS.length ? 'Снять выбор' : 'Выбрать все';
}

function pluralize(value, one, few, many) {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function markSettingsChanged() {
  if (!state.results.length || state.isTesting) return;
  if (getSelectedServers().length > 32) {
    setScanState('error', 'Можно проверять не более 32 адресов за раз');
    return;
  }
  elements.scanIndicator.className = 'scan-indicator';
  elements.scanStatus.textContent = 'Список изменён — запустите проверку';
}

function showToast(message, isError = false) {
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle('is-error', isError);
  elements.toast.classList.add('is-visible');
  state.toastTimer = setTimeout(() => elements.toast.classList.remove('is-visible'), 3400);
}

function formatMs(value, digits = 1) {
  if (!Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  const precision = number >= 100 ? 0 : (number >= 10 ? 1 : digits);
  return number.toFixed(precision).replace(/\.0$/, '');
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
}

function getProviderInitials(name) {
  const provider = PROVIDERS.find((item) => item.name === name);
  if (provider) return provider.short;
  return name === 'Пользовательский' ? 'Мой' : String(name).slice(0, 2).toUpperCase();
}

function resultStatus(result) {
  if (result.error) return { className: 'status-offline', label: 'IP не найден' };
  if (result.dns?.responded && result.dns?.rcode === 0) return { className: 'status-online', label: 'DNS доступен' };
  if (result.dns?.responded) return { className: 'status-partial', label: `Ответ · ${result.dns.rcodeName || 'ошибка'}` };
  if (result.ping?.reachable) return { className: 'status-partial', label: 'Только ping' };
  return { className: 'status-offline', label: 'Нет ответа' };
}

function sortedResults(results = state.results) {
  const key = state.sorting;
  return [...results].sort((a, b) => {
    const aValue = key === 'dns' ? a.dns?.ms : a.ping?.ms;
    const bValue = key === 'dns' ? b.dns?.ms : b.ping?.ms;
    const aUsable = Number.isFinite(aValue) && (key === 'dns' ? a.dns?.responded : a.ping?.reachable);
    const bUsable = Number.isFinite(bValue) && (key === 'dns' ? b.dns?.responded : b.ping?.reachable);
    if (aUsable && bUsable) return aValue - bValue;
    if (aUsable) return -1;
    if (bUsable) return 1;
    return a.address.localeCompare(b.address);
  });
}

function renderStats() {
  const count = state.results.length;
  const dnsResponded = state.results.filter((result) => result.dns?.responded);
  const pings = state.results.filter((result) => result.ping?.reachable && Number.isFinite(result.ping.ms));
  const dnsWithTime = dnsResponded.filter((result) => Number.isFinite(result.dns.ms));
  const bestDns = dnsWithTime.reduce((best, result) => !best || result.dns.ms < best.dns.ms ? result : best, null);
  const bestPing = pings.reduce((best, result) => !best || result.ping.ms < best.ping.ms ? result : best, null);
  const average = dnsWithTime.length
    ? dnsWithTime.reduce((sum, result) => sum + result.dns.ms, 0) / dnsWithTime.length
    : null;

  elements.respondedStat.textContent = String(dnsResponded.length);
  elements.respondedTotal.textContent = `/ ${count}`;
  elements.bestDnsStat.textContent = bestDns ? formatMs(bestDns.dns.ms) : '—';
  elements.bestDnsName.textContent = bestDns ? `${bestDns.name} · ${bestDns.address}` : (count ? 'Нет DNS-ответов' : 'Ждём измерения');
  elements.bestPingStat.textContent = bestPing ? formatMs(bestPing.ping.ms) : '—';
  elements.bestPingName.textContent = bestPing ? `${bestPing.name} · ${bestPing.address}` : (count ? 'ICMP не ответил' : 'Может быть отключён');
  elements.averageDnsStat.textContent = average === null ? '—' : formatMs(average);
  renderChart(dnsWithTime);
}

function renderChart(results) {
  if (!results.length) {
    elements.latencyChart.innerHTML = '<div class="chart-empty"><span class="empty-pulse"></span>Нет DNS-ответов для диаграммы</div>';
    return;
  }
  const fastest = [...results].sort((a, b) => a.dns.ms - b.dns.ms).slice(0, 6);
  const max = Math.max(...fastest.map((result) => result.dns.ms), 1);
  elements.latencyChart.innerHTML = fastest.map((result) => {
    const label = `${result.name} · ${result.address}`;
    const width = Math.max(3, Math.round((result.dns.ms / max) * 100));
    return `<div class="chart-item" title="${escapeHtml(label)} — ${formatMs(result.dns.ms)} мс">
      <div class="chart-item-top"><span class="chart-name">${escapeHtml(result.name)} · ${escapeHtml(result.address)}</span><span class="chart-value">${formatMs(result.dns.ms)}</span></div>
      <div class="chart-track"><div class="chart-fill" style="width:${width}%"></div></div>
    </div>`;
  }).join('');
}

function renderTable() {
  if (!state.results.length) {
    elements.resultsBody.innerHTML = '<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">↗</span><span>Ожидаем результаты проверки…</span></td></tr>';
    return;
  }
  const rows = sortedResults().map((result) => {
    const initials = getProviderInitials(result.name);
    const pingText = result.ping?.reachable
      ? (result.ping.display || (Number.isFinite(result.ping.ms) ? `${formatMs(result.ping.ms)} мс` : 'Ответ'))
      : (result.ping?.error || 'Нет ICMP-ответа');
    const dnsText = result.dns?.responded
      ? `${formatMs(result.dns.ms)} мс`
      : 'Таймаут';
    const dnsClass = result.dns?.responded ? (result.dns.rcode === 0 ? 'dns-good' : 'dns-error') : 'latency-muted';
    const status = resultStatus(result);
    return `<tr>
      <td><div class="server-cell"><span class="server-mark">${escapeHtml(initials)}</span><span class="server-name-copy"><strong>${escapeHtml(result.name)}</strong><small>${escapeHtml(result.address)}</small></span></div></td>
      <td class="ip-cell">${escapeHtml(result.ip || '—')}</td>
      <td class="latency-cell ${result.ping?.reachable ? '' : 'latency-muted'}">${escapeHtml(pingText)}</td>
      <td class="latency-cell ${dnsClass}">${escapeHtml(dnsText)}</td>
      <td><span class="status-badge ${status.className}">${escapeHtml(status.label)}</span></td>
    </tr>`;
  });
  elements.resultsBody.innerHTML = rows.join('');
}

function renderResults() {
  renderStats();
  renderTable();
  elements.exportButton.disabled = state.results.length === 0;
  elements.sortButton.querySelector('span').textContent = `${state.sorting === 'dns' ? 'DNS RTT' : 'ICMP ping'} ↑`;
}

function setScanState(kind, text, duration = '') {
  elements.scanIndicator.className = `scan-indicator${kind === 'running' ? ' is-running' : kind === 'done' ? ' is-done' : kind === 'error' ? ' is-error' : ''}`;
  elements.scanStatus.textContent = text;
  elements.scanDuration.textContent = duration;
}

async function runTest({ automatic = false } = {}) {
  if (state.isTesting) return;
  const servers = getSelectedServers();
  if (!servers.length) {
    showToast('Выберите DNS-провайдера или добавьте адрес.', true);
    return;
  }
  if (servers.length > 32) {
    setScanState('error', 'Можно проверять не более 32 адресов за раз');
    showToast('Сократите список до 32 DNS-адресов.', true);
    return;
  }

  state.isTesting = true;
  elements.runTestButton.disabled = true;
  elements.runTestLabel.textContent = 'Проверяем…';
  elements.tableDescription.textContent = `Проверяем ${servers.length} ${pluralize(servers.length, 'адрес', 'адреса', 'адресов')}`;
  setScanState('running', automatic ? 'Автоматическая проверка…' : 'Проверяем DNS и ICMP ping…');
  elements.resultsBody.innerHTML = '<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">↗</span><span>Отправляем DNS-запросы и ICMP ping…</span></td></tr>';

  try {
    const response = await fetch('/api/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось выполнить проверку.');
    state.results = data.results || [];
    renderResults();
    const responded = state.results.filter((result) => result.dns?.responded).length;
    const duration = Number.isFinite(data.durationMs) ? `${(data.durationMs / 1000).toFixed(1)} с` : '';
    setScanState('done', `Проверено ${state.results.length} · ответили ${responded}`, duration);
    elements.lastUpdated.textContent = `Последнее измерение · ${formatDate(data.checkedAt)}`;
    elements.tableDescription.textContent = `${state.results.length} ${pluralize(state.results.length, 'сервер проверен', 'сервера проверено', 'серверов проверено')}`;
  } catch (error) {
    setScanState('error', 'Ошибка проверки', '');
    showToast(error.message || 'Не удалось связаться с локальным сервером приложения.', true);
    elements.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="5"><span class="empty-state-icon">!</span><span>${escapeHtml(error.message || 'Не удалось получить результаты')}</span></td></tr>`;
  } finally {
    state.isTesting = false;
    updateSelectedCount();
  }
}

function configureAutoRun() {
  if (state.autoTimer) clearInterval(state.autoTimer);
  state.autoTimer = null;
  const copy = document.querySelector('.auto-copy');
  if (elements.autoRunToggle.checked) {
    state.autoTimer = setInterval(() => runTest({ automatic: true }), 60_000);
    copy.innerHTML = '<strong>Автопроверка включена</strong><small>Повторять каждые 60 секунд</small>';
  } else {
    copy.innerHTML = '<strong>Автопроверка выключена</strong><small>Только по кнопке «Проверить»</small>';
  }
}

async function loadLocalInfo() {
  try {
    const response = await fetch('/api/info');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось получить IP.');
    const addresses = data.localAddresses || [];
    if (addresses.length) {
      elements.localIpList.innerHTML = addresses.map((item) => `<span class="ip-address-chip" title="${escapeHtml(item.interface || '')} · ${escapeHtml(item.family)}">${escapeHtml(item.address)}</span>`).join('');
      elements.localHostname.textContent = `${data.hostname || 'Устройство'} · локальный IP`;
    } else {
      elements.localIpList.innerHTML = '<span class="ip-address-chip">IP не найден</span>';
      elements.localHostname.textContent = `${data.hostname || 'Среда запуска'} · активный интерфейс не обнаружен`;
    }
  } catch {
    elements.localIpList.innerHTML = '<span class="ip-address-chip">недоступно</span>';
    elements.localHostname.textContent = 'Не удалось определить локальный IP';
  }
}

async function resolveCustomServers(items) {
  const candidates = items.filter((item) => item && item.address);
  if (!candidates.length) return;
  try {
    const response = await fetch('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers: candidates.map((item) => ({ name: item.name, address: item.address })) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось определить IP.');
    for (const resolved of data.items || []) {
      const item = state.customServers.find((candidate) => candidate.address.toLowerCase() === resolved.address.toLowerCase());
      if (!item) continue;
      item.resolving = false;
      item.ip = resolved.ip;
      item.error = resolved.error;
    }
    renderCustomTags();
  } catch {
    for (const item of candidates) {
      const current = state.customServers.find((candidate) => candidate.address.toLowerCase() === item.address.toLowerCase());
      if (current) {
        current.resolving = false;
        current.error = 'Не удалось определить IP';
      }
    }
    renderCustomTags();
  }
}

function addCustomServers() {
  const addresses = elements.customInput.value.split(/[\s,;]+/).map((value) => value.trim()).filter(Boolean);
  if (!addresses.length) {
    showToast('Введите IP-адрес или доменное имя DNS-сервера.', true);
    elements.customInput.focus();
    return;
  }

  const currentCount = getSelectedServers().length;
  const existing = new Set([
    ...getSelectedServers().map((server) => server.address.toLowerCase()),
    ...state.customServers.map((server) => server.address.toLowerCase()),
  ]);
  const added = [];
  const invalid = [];
  let remaining = Math.max(0, 32 - currentCount);
  let limitReached = false;
  for (const address of addresses) {
    if (existing.has(address.toLowerCase())) continue;
    if (address.length > 253) {
      invalid.push(address);
      continue;
    }
    if (remaining === 0) {
      limitReached = true;
      continue;
    }
    existing.add(address.toLowerCase());
    const entry = { name: 'Пользовательский', address, ip: null, resolving: true, error: null };
    state.customServers.push(entry);
    added.push(entry);
    remaining -= 1;
  }

  elements.customInput.value = '';
  renderCustomTags();
  updateSelectedCount();
  markSettingsChanged();
  if (added.length) resolveCustomServers(added);
  if (limitReached) showToast('Можно проверять не более 32 адресов за один запуск; остальные пропущены.', true);
  else if (invalid.length) showToast(`Слишком длинный адрес пропущен: ${invalid[0]}`, true);
  else if (!added.length) showToast('Такие адреса уже добавлены или выбраны.', false);
  else showToast(`Добавлено: ${added.length} ${pluralize(added.length, 'адрес', 'адреса', 'адресов')}. Определяем IP автоматически.`);
}

function downloadCsv() {
  if (!state.results.length) return;
  const columns = ['DNS-сервер', 'Адрес', 'Определённый IP', 'ICMP ping, мс', 'DNS RTT, мс', 'DNS ответ', 'Статус'];
  const rows = state.results.map((result) => {
    const status = resultStatus(result).label;
    return [
      result.name,
      result.address,
      result.ip || '',
      result.ping?.reachable && Number.isFinite(result.ping.ms) ? result.ping.ms : '',
      result.dns?.responded && Number.isFinite(result.dns.ms) ? result.dns.ms : '',
      result.dns?.rcodeName || '',
      status,
    ];
  });
  const csv = [columns, ...rows].map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dns-pulse-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function bindEvents() {
  elements.selectAllButton.addEventListener('click', () => {
    if (state.selectedProviders.size === PROVIDERS.length) state.selectedProviders.clear();
    else for (const provider of PROVIDERS) state.selectedProviders.add(provider.id);
    renderProviders();
    updateSelectedCount();
    markSettingsChanged();
  });
  elements.addCustomButton.addEventListener('click', addCustomServers);
  elements.customInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') addCustomServers();
  });
  elements.runTestButton.addEventListener('click', () => runTest());
  elements.autoRunToggle.addEventListener('change', configureAutoRun);
  elements.sortButton.addEventListener('click', () => {
    state.sorting = state.sorting === 'dns' ? 'ping' : 'dns';
    renderTable();
    elements.sortButton.querySelector('span').textContent = `${state.sorting === 'dns' ? 'DNS RTT' : 'ICMP ping'} ↑`;
  });
  elements.exportButton.addEventListener('click', downloadCsv);
}

function start() {
  renderProviders();
  renderCustomTags();
  bindEvents();
  updateSelectedCount();
  configureAutoRun();
  loadLocalInfo();
  runTest();
}

start();
