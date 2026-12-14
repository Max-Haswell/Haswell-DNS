'use strict';

const { RELEASES_PAGE_URL, parseVersion } = require('./update-check');

const CHECK_UPDATES_CHANNEL = 'dns-pulse:check-updates';
const OPEN_RELEASES_CHANNEL = 'dns-pulse:open-releases';

function isTrustedMainFrame(event, mainWindow, server) {
  const webContents = mainWindow?.webContents;
  const frame = event?.senderFrame;
  const address = server?.address?.();
  if (!webContents || event.sender !== webContents || !frame || frame !== webContents.mainFrame) return false;
  if (!address || typeof address !== 'object' || !Number.isInteger(address.port)) return false;

  try {
    const url = new URL(frame.url);
    return url.origin === `http://127.0.0.1:${address.port}` && url.pathname === '/';
  } catch {
    return false;
  }
}

function registerUpdateIpc({ ipcMain, app, shell, getMainWindow, getServer, checkForUpdates }) {
  if (!ipcMain || !app || !shell || typeof getMainWindow !== 'function' || typeof getServer !== 'function'
    || typeof checkForUpdates !== 'function') {
    throw new TypeError('Invalid update IPC dependencies.');
  }

  const isTrusted = (event) => isTrustedMainFrame(event, getMainWindow(), getServer());
  ipcMain.handle(CHECK_UPDATES_CHANNEL, async (event) => {
    if (!isTrusted(event)) throw new Error('Update checks are only available to the DNS Pulse window.');
    return checkForUpdates(app.getVersion());
  });
  ipcMain.handle(OPEN_RELEASES_CHANNEL, async (event, version) => {
    if (!isTrusted(event)) throw new Error('Release links are only available to the DNS Pulse window.');
    const releaseVersion = parseVersion(version).text;
    await shell.openExternal(`${RELEASES_PAGE_URL}/tag/v${releaseVersion}`);
    return true;
  });
}

module.exports = {
  CHECK_UPDATES_CHANNEL,
  OPEN_RELEASES_CHANNEL,
  isTrustedMainFrame,
  registerUpdateIpc,
};
