'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { RELEASES_PAGE_URL } = require('../desktop/update-check');
const {
  CHECK_UPDATES_CHANNEL,
  OPEN_RELEASES_CHANNEL,
  isTrustedMainFrame,
  registerUpdateIpc,
} = require('../desktop/update-ipc');

function makeFixture() {
  const handlers = new Map();
  const opened = [];
  const calls = [];
  const frame = { url: 'http://127.0.0.1:4173/' };
  const webContents = { mainFrame: frame };
  const mainWindow = { webContents };
  const server = { address: () => ({ port: 4173 }) };
  const ipcMain = { handle: (channel, handler) => handlers.set(channel, handler) };
  const app = { getVersion: () => '1.2.3' };
  const shell = { openExternal: async (url) => opened.push(url) };
  const checkForUpdates = async (version) => {
    calls.push(version);
    return { currentVersion: version, latestVersion: '2.0.0', updateAvailable: true };
  };

  registerUpdateIpc({
    ipcMain,
    app,
    shell,
    getMainWindow: () => mainWindow,
    getServer: () => server,
    checkForUpdates,
  });

  return {
    handlers,
    opened,
    calls,
    frame,
    webContents,
    mainWindow,
    server,
    event: { sender: webContents, senderFrame: frame },
  };
}

test('update IPC allows only the trusted top-level DNS Pulse window', () => {
  const fixture = makeFixture();
  assert.equal(isTrustedMainFrame(fixture.event, fixture.mainWindow, fixture.server), true);
  assert.equal(isTrustedMainFrame({ sender: {}, senderFrame: fixture.frame }, fixture.mainWindow, fixture.server), false);
  assert.equal(isTrustedMainFrame({
    sender: fixture.webContents,
    senderFrame: { url: fixture.frame.url },
  }, fixture.mainWindow, fixture.server), false);
  assert.equal(isTrustedMainFrame({
    sender: fixture.webContents,
    senderFrame: { url: 'https://github.com/' },
  }, fixture.mainWindow, fixture.server), false);
  assert.equal(isTrustedMainFrame({
    sender: fixture.webContents,
    senderFrame: { url: 'http://127.0.0.1:4173/app.js' },
  }, fixture.mainWindow, fixture.server), false);
});

test('update IPC checks the installed app version and opens only its validated GitHub release', async () => {
  const fixture = makeFixture();
  const check = fixture.handlers.get(CHECK_UPDATES_CHANNEL);
  const open = fixture.handlers.get(OPEN_RELEASES_CHANNEL);
  assert.equal(typeof check, 'function');
  assert.equal(typeof open, 'function');

  const result = await check(fixture.event);
  assert.equal(result.latestVersion, '2.0.0');
  assert.deepEqual(fixture.calls, ['1.2.3']);

  assert.equal(await open(fixture.event, 'v2.0.0'), true);
  assert.deepEqual(fixture.opened, [`${RELEASES_PAGE_URL}/tag/v2.0.0`]);
  await assert.rejects(open(fixture.event, 'https://attacker.example/'), /stable major\.minor\.patch/);
  assert.equal(fixture.opened.length, 1);
});

test('update IPC rejects requests from untrusted windows and frames', async () => {
  const fixture = makeFixture();
  const check = fixture.handlers.get(CHECK_UPDATES_CHANNEL);
  const open = fixture.handlers.get(OPEN_RELEASES_CHANNEL);
  const untrusted = { sender: {}, senderFrame: fixture.frame };

  await assert.rejects(check(untrusted), /only available to the DNS Pulse window/);
  await assert.rejects(open(untrusted, '2.0.0'), /only available to the DNS Pulse window/);
  assert.deepEqual(fixture.calls, []);
  assert.deepEqual(fixture.opened, []);
});
