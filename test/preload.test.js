'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { CHECK_UPDATES_CHANNEL, OPEN_RELEASES_CHANNEL } = require('../desktop/update-ipc');

const PRELOAD_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'preload.js'), 'utf8');

test('preload exposes only narrow update-check and release-opening methods', async () => {
  let exposedName = '';
  let exposedApi;
  const calls = [];
  const electron = {
    contextBridge: {
      exposeInMainWorld: (name, api) => {
        exposedName = name;
        exposedApi = api;
      },
    },
    ipcRenderer: {
      invoke: (...args) => {
        calls.push(args);
        return Promise.resolve(true);
      },
    },
  };

  vm.runInNewContext(PRELOAD_SOURCE, {
    require: (name) => {
      assert.equal(name, 'electron');
      return electron;
    },
  }, { filename: 'desktop/preload.js' });

  assert.equal(exposedName, 'dnsPulseUpdates');
  assert.deepEqual(Object.keys(exposedApi).sort(), ['checkForUpdates', 'openRelease']);
  assert.equal(Object.isFrozen(exposedApi), true);
  await exposedApi.checkForUpdates();
  await exposedApi.openRelease('1.0.17');
  assert.deepEqual(calls, [
    [CHECK_UPDATES_CHANNEL],
    [OPEN_RELEASES_CHANNEL, '1.0.17'],
  ]);
});
