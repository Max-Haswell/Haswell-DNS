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

function loadFunction(startName, endName, globals = {}) {
  const findFunction = (name, from = 0) => [`function ${name}(`, `async function ${name}(`]
    .map((marker) => APP_SOURCE.indexOf(marker, from))
    .filter((index) => index >= 0)
    .sort((left, right) => left - right)[0] ?? -1;
  const start = findFunction(startName);
  const end = findFunction(endName, Math.max(0, start));
  assert.notEqual(start, -1, `Missing ${startName} in public/app.js`);
  assert.notEqual(end, -1, `Missing ${endName} after ${startName}`);
  const context = vm.createContext({ Promise, ...globals });
  vm.runInContext(APP_SOURCE.slice(start, end), context, { filename: 'public/app.js' });
  return context;
}

function makeElements() {
  const classes = new Set();
  return {
    updateStatus: {
      textContent: '',
      classList: {
        toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
        contains: (name) => classes.has(name),
      },
    },
    checkUpdatesButton: { disabled: false, hidden: false },
    openReleasesButton: { hidden: true, textContent: '' },
    classes,
  };
}

test('automatic update check reports a newer stable version and coalesces simultaneous requests', async () => {
  const state = { updateCheckStatus: 'starting', updateCheckPromise: null, latestReleaseVersion: '', updateAnnouncedVersion: '' };
  const elements = makeElements();
  const notifications = [];
  let calls = 0;
  let resolveCheck;
  const context = loadFunction('checkForAppUpdates', 'openAppRelease', {
    state,
    showToast: (message) => notifications.push(message),
    t: (key, values = {}) => `${key}:${values.version || ''}`,
    window: {
      dnsPulseUpdates: {
        checkForUpdates: () => {
          calls += 1;
          return new Promise((resolve) => { resolveCheck = resolve; });
        },
      },
    },
    renderUpdateStatus: () => {
      elements.checkUpdatesButton.disabled = state.updateCheckStatus === 'checking';
    },
  });

  const first = context.checkForAppUpdates();
  const duplicate = context.checkForAppUpdates();
  assert.equal(first, duplicate);
  assert.equal(state.updateCheckStatus, 'checking');
  await Promise.resolve();
  assert.equal(calls, 1);
  resolveCheck({ latestVersion: '1.0.17', updateAvailable: true });
  const result = await first;
  assert.equal(result.updateAvailable, true);
  assert.equal(state.latestReleaseVersion, '1.0.17');
  assert.equal(state.updateCheckStatus, 'available');
  assert.equal(state.updateCheckPromise, null);
  assert.deepEqual(notifications, ['updateCheckAvailable:1.0.17']);
});

test('renderer leaves the app usable when the update service fails and supports a future manual retry', async () => {
  const state = { updateCheckStatus: 'starting', updateCheckPromise: null, latestReleaseVersion: '' };
  let calls = 0;
  const context = loadFunction('checkForAppUpdates', 'openAppRelease', {
    state,
    window: {
      dnsPulseUpdates: {
        checkForUpdates: async () => {
          calls += 1;
          if (calls === 1) throw new Error('offline');
          return { latestVersion: '1.0.16', updateAvailable: false };
        },
      },
    },
    renderUpdateStatus: () => {},
  });

  assert.equal(await context.checkForAppUpdates(), null);
  assert.equal(state.updateCheckStatus, 'failed');
  assert.equal(state.updateCheckPromise, null);
  const result = await context.checkForAppUpdates();
  assert.equal(result.updateAvailable, false);
  assert.equal(state.updateCheckStatus, 'current');
  assert.equal(calls, 2);
});

test('release button opens the latest version through the narrow preload API', async () => {
  const state = { latestReleaseVersion: '1.0.17' };
  const opened = [];
  const toasts = [];
  const context = loadFunction('openAppRelease', 'renderExternalIp', {
    state,
    window: { dnsPulseUpdates: { openRelease: async (version) => opened.push(version) } },
    showToast: (message) => toasts.push(message),
    t: (key) => key,
  });

  await context.openAppRelease();
  assert.deepEqual(opened, ['1.0.17']);
  assert.deepEqual(toasts, []);
});

test('update status distinguishes checking, current, newer-release, and offline states', () => {
  const state = { updateCheckStatus: 'checking', latestReleaseVersion: '' };
  const elements = makeElements();
  const context = loadFunction('renderUpdateStatus', 'checkForAppUpdates', {
    state,
    elements,
    t: (key, values = {}) => `${key}:${values.version || ''}`,
  });

  context.renderUpdateStatus();
  assert.equal(elements.updateStatus.textContent, 'updateCheckInProgress:');
  assert.equal(elements.checkUpdatesButton.disabled, true);
  assert.equal(elements.openReleasesButton.hidden, true);

  state.updateCheckStatus = 'current';
  context.renderUpdateStatus();
  assert.equal(elements.updateStatus.textContent, 'updateCheckCurrent:');
  assert.equal(elements.checkUpdatesButton.disabled, false);

  state.updateCheckStatus = 'available';
  state.latestReleaseVersion = '1.0.17';
  context.renderUpdateStatus();
  assert.equal(elements.updateStatus.textContent, 'updateCheckAvailable:1.0.17');
  assert.equal(elements.classes.has('is-available'), true);
  assert.equal(elements.openReleasesButton.hidden, false);
  assert.equal(elements.openReleasesButton.textContent, 'openUpdateRelease:1.0.17');

  state.updateCheckStatus = 'failed';
  state.latestReleaseVersion = '1.0.17';
  context.renderUpdateStatus();
  assert.equal(elements.updateStatus.textContent, 'updateCheckFailed:1.0.17');
  assert.equal(elements.classes.has('is-error'), true);
  assert.equal(elements.checkUpdatesButton.disabled, false);
  assert.equal(elements.openReleasesButton.hidden, false);
  assert.equal(elements.openReleasesButton.textContent, 'openUpdateRelease:1.0.17');
});

test('update controls are present, translated, and responsive in the desktop header', () => {
  for (const id of ['updateStatus', 'checkUpdatesButton', 'openReleasesButton']) {
    assert.match(INDEX_SOURCE, new RegExp(`\\bid="${id}"`), `Missing update control: ${id}`);
  }
  assert.match(INDEX_SOURCE, /data-i18n="updateCheckStarting"/);
  assert.match(APP_SOURCE, /updateCheckAvailable: 'Доступно обновление: v\{version\}'/);
  assert.match(APP_SOURCE, /updateCheckAvailable: 'Update available: v\{version\}'/);
  assert.match(STYLE_SOURCE, /\.update-status\.is-available/);
  assert.match(STYLE_SOURCE, /@media \(max-width: 1120px\) \{\s*\.topbar \{[^}]*flex-wrap: wrap/);
});
