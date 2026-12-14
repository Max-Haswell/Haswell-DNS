'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell, net } = require('electron');
const { checkForUpdates } = require('./update-check');
const { registerUpdateIpc } = require('./update-ipc');

const smokeFile = process.env.DNS_PULSE_SMOKE_FILE || '';
const isSmokeTest = Boolean(smokeFile);
let mainWindow = null;
let server = null;

if (process.env.DNS_PULSE_USER_DATA) {
  const userDataPath = path.resolve(process.env.DNS_PULSE_USER_DATA);
  fs.mkdirSync(userDataPath, { recursive: true });
  app.setPath('userData', userDataPath);
}

app.setAppUserModelId('com.maxhaswell.dnspulse');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  registerUpdateIpc({
    ipcMain,
    app,
    shell,
    getMainWindow: () => mainWindow,
    getServer: () => server,
    checkForUpdates: (version) => checkForUpdates(version, {
      fetchImpl: (url, options) => net.fetch(url, options),
    }),
  });

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  function showStartupError(error) {
    console.error('Не удалось открыть DNS Pulse:', error.message);
    if (!isSmokeTest) dialog.showErrorBox('DNS Pulse', `Не удалось запустить приложение.\n\n${error.message}`);
    app.quit();
  }

  function readSavedPort() {
    const file = path.join(app.getPath('userData'), 'server-port.txt');
    try {
      const port = Number(fs.readFileSync(file, 'utf8').trim());
      return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
    } catch {
      return null;
    }
  }

  function savePort(port) {
    const directory = app.getPath('userData');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'server-port.txt'), String(port), 'utf8');
  }

  function createMainWindow(port) {
    const origin = `http://127.0.0.1:${port}`;
    mainWindow = new BrowserWindow({
      title: 'DNS Pulse',
      width: 1480,
      height: 980,
      minWidth: 900,
      minHeight: 680,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#f4f7fb',
      icon: path.join(__dirname, '..', 'public', 'app-icon.png'),
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: path.join(__dirname, 'preload.js'),
        backgroundThrottling: !isSmokeTest,
      },
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('page-title-updated', (event, title) => {
      event.preventDefault();
      if (!mainWindow) return;
      const versionLabel = `v${app.getVersion()}`;
      mainWindow.setTitle(title.includes(versionLabel) ? title : `${title} · ${versionLabel}`);
    });
    mainWindow.once('ready-to-show', () => {
      if (!isSmokeTest) mainWindow.show();
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
      if (url !== `${origin}/` && !url.startsWith(`${origin}/`)) event.preventDefault();
    });
    mainWindow.webContents.on('did-finish-load', async () => {
      if (isSmokeTest) {
        try {
          const smokeChecks = await mainWindow.webContents.executeJavaScript(`(async () => {
            const english = document.getElementById('languageEnButton');
            const russian = document.getElementById('languageRuButton');
            const allServersParallelWorks = !document.getElementById('concurrency') && window.DNSPulse?.getSettings?.().concurrency === 96;
            const appVersion = document.getElementById('appVersion');
            const externalIp = document.getElementById('externalIpValue');
            const updateStatus = document.getElementById('updateStatus');
            const checkUpdatesButton = document.getElementById('checkUpdatesButton');
            const openReleasesButton = document.getElementById('openReleasesButton');
            const updateBridge = window.dnsPulseUpdates;
            const updateControlsVisible = Boolean(updateStatus?.textContent && checkUpdatesButton && openReleasesButton);
            const updateBridgeAvailable = typeof updateBridge?.checkForUpdates === 'function' && typeof updateBridge?.openRelease === 'function';
            const brandIcon = document.querySelector('.brand-mark');
            const brandAuthor = document.querySelector('.brand-author');
            const pingSortButton = document.querySelector('[data-sort-key="ping"]');
            const dnsSortButton = document.querySelector('[data-sort-key="dns"]');
            const providerIcons = [...document.querySelectorAll('.provider-logo')];
            const providerIconFailures = providerIcons.filter((icon) => {
              if (icon.classList.contains('provider-logo-fallback')) return !icon.textContent.trim();
              return !(icon instanceof HTMLImageElement && icon.complete && icon.naturalWidth > 0);
            }).map((icon) => ({
              provider: icon.closest('[data-provider-card]')?.getAttribute('data-provider-card') || '',
              source: icon.getAttribute('src') || '',
              type: icon.tagName.toLowerCase(),
            }));
            const providers = window.DNSPulse?.getProviders?.() || [];
            const expectedProviderGroups = providers.length;
            const providerLabel = window.DNSPulse?.getInternetProviderLabel;
            const internetProviderParsingWorks = typeof providerLabel === 'function' &&
              providerLabel({ connection: { isp: 'Example ISP' } }) === 'Example ISP' &&
              providerLabel({ isp: 'Example ISP' }) === 'Example ISP' &&
              providerLabel({ org: 'AS64500 Example Network' }) === 'Example Network' &&
              providerLabel({ as: 'AS64502 Example Transit' }) === 'Example Transit' &&
              providerLabel({ company: { name: 'Example Company' } }) === 'Example Company' &&
              providerLabel({ connection: { isp: 'unknown', org: 'AS64501 Fallback Carrier' } }) === 'Fallback Carrier' &&
              providerLabel({ org: 'unknown' }) === null;
            if (!english || !russian || !allServersParallelWorks || !appVersion || !externalIp || !updateStatus || !checkUpdatesButton || !openReleasesButton) return { languageSwitchWorks: false, allServersParallelWorks: false, versionVisible: false, externalIpVisible: false, updateControlsVisible, updateBridgeAvailable, providerGroupingWorks: false, brandIconLoaded: false, brandAuthorVisible: false, headerSortWorks: false, providerIconsLoaded: false, providerIconFailures, internetProviderParsingWorks, expectedProviderGroups, networkLookupsFinished: false, initialTestFinished: false, initialTestResultGroups: 0 };
            const infoResponse = await fetch('/api/info');
            const info = infoResponse.ok ? await infoResponse.json() : null;
            const expectedVersion = typeof info?.version === 'string' ? 'v' + info.version : '';
            const versionDeadline = Date.now() + 5000;
            while (expectedVersion && appVersion.textContent !== expectedVersion && Date.now() < versionDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 50));
            }
            const groups = typeof groupResultsByProvider === 'function'
              ? groupResultsByProvider([
                { name: 'Cloudflare', address: '1.1.1.1' },
                { name: 'Cloudflare', address: '1.0.0.1' },
                { name: 'Google', address: '8.8.8.8' },
              ])
              : [];
            const cloudflareGroup = groups.find((group) => group.provider?.id === 'cloudflare');
            english.click();
            const switchedToEnglish = document.documentElement.lang === 'en' && document.title.includes('DNS Server Tester');
            russian.click();
            const networkValues = () => ['externalIpValue', 'ispValue', 'networkInterfaceValue', 'systemDnsValue', 'upstreamDnsValue']
              .map((id) => document.getElementById(id)?.textContent.trim() || '');
            const isDetecting = (value) => value === 'Определяем…' || value === 'Detecting…';
            const networkDeadline = Date.now() + 9000;
            while (networkValues().some(isDetecting) && Date.now() < networkDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 100));
            }
            const networkProfileValues = networkValues();
            const networkLookupsFinished = networkProfileValues.every((value) => value && !isDetecting(value));
            const networkProfileDiagnostics = typeof state === 'undefined' ? null : {
              requestId: state.profileRequestId,
              profileLoading: state.profileLoading,
              externalIpChecked: state.externalIpChecked,
              networkProfileReady: Boolean(state.networkProfile),
              networkProfileError: Boolean(state.networkProfile?.error),
              deadlineArmed: Boolean(state.profileDeadlineTimer),
              startupError: state.startupError || null,
              documentVisibility: document.visibilityState,
            };
            const scanIndicator = document.getElementById('scanIndicator');
            const testDeadline = Date.now() + 120000;
            while (scanIndicator?.classList.contains('is-running') && Date.now() < testDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 100));
            }
            const initialTestFinished = !scanIndicator?.classList.contains('is-running');
            const initialTestResultGroups = document.querySelectorAll('#resultsBody .provider-result-row').length;
            let headerSortWorks = false;
            if (pingSortButton && dnsSortButton) {
              pingSortButton.click();
              const ascending = pingSortButton.closest('th')?.getAttribute('aria-sort') === 'ascending' && pingSortButton.getAttribute('aria-pressed') === 'true';
              pingSortButton.click();
              const descending = pingSortButton.closest('th')?.getAttribute('aria-sort') === 'descending' && pingSortButton.getAttribute('aria-pressed') === 'true';
              pingSortButton.click();
              headerSortWorks = ascending && descending && dnsSortButton.closest('th')?.getAttribute('aria-sort') === 'none';
            }
            return {
              languageSwitchWorks: switchedToEnglish && document.documentElement.lang === 'ru',
              allServersParallelWorks,
              versionVisible: Boolean(expectedVersion) && appVersion.textContent === expectedVersion,
              expectedVersion,
              displayedVersion: appVersion.textContent,
              externalIpVisible: externalIp.textContent.length > 0,
              updateControlsVisible,
              updateBridgeAvailable,
              providerGroupingWorks: groups.length === 2 && cloudflareGroup?.results.length === 2,
              brandIconLoaded: brandIcon instanceof HTMLImageElement && brandIcon.complete && brandIcon.naturalWidth > 0,
              brandAuthorVisible: brandAuthor?.textContent.trim() === 'Автор: Max_Haswell',
              headerSortWorks,
              providerIconsLoaded: providerIcons.length === expectedProviderGroups && providerIconFailures.length === 0,
              providerIconFailures,
              internetProviderParsingWorks,
              expectedProviderGroups,
              networkLookupsFinished,
              networkProfileValues,
              networkProfileDiagnostics,
              initialTestFinished,
              initialTestResultGroups,
            };
          })()`);
          fs.mkdirSync(path.dirname(smokeFile), { recursive: true });
          fs.writeFileSync(smokeFile, JSON.stringify({
            loaded: true,
            languageSwitchWorks: smokeChecks.languageSwitchWorks === true,
            allServersParallelWorks: smokeChecks.allServersParallelWorks === true,
            versionVisible: smokeChecks.versionVisible === true,
            expectedVersion: smokeChecks.expectedVersion,
            displayedVersion: smokeChecks.displayedVersion,
            externalIpVisible: smokeChecks.externalIpVisible === true,
            updateControlsVisible: smokeChecks.updateControlsVisible === true,
            updateBridgeAvailable: smokeChecks.updateBridgeAvailable === true,
            providerGroupingWorks: smokeChecks.providerGroupingWorks === true,
            brandIconLoaded: smokeChecks.brandIconLoaded === true,
            brandAuthorVisible: smokeChecks.brandAuthorVisible === true,
            headerSortWorks: smokeChecks.headerSortWorks === true,
            providerIconsLoaded: smokeChecks.providerIconsLoaded === true,
            providerIconFailures: smokeChecks.providerIconFailures || [],
            internetProviderParsingWorks: smokeChecks.internetProviderParsingWorks === true,
            expectedProviderGroups: smokeChecks.expectedProviderGroups,
            networkLookupsFinished: smokeChecks.networkLookupsFinished === true,
            networkProfileValues: smokeChecks.networkProfileValues,
            networkProfileDiagnostics: smokeChecks.networkProfileDiagnostics,
            initialTestFinished: smokeChecks.initialTestFinished === true,
            initialTestResultGroups: smokeChecks.initialTestResultGroups,
            url: origin,
            title: mainWindow.getTitle(),
          }), 'utf8');
        } catch (error) {
          console.error('Не удалось проверить окно приложения:', error.message);
        }
      } else if (!mainWindow.isVisible()) {
        mainWindow.show();
      }
    });
    mainWindow.on('closed', () => { mainWindow = null; });
    mainWindow.loadURL(`${origin}/`).catch(showStartupError);
  }

  app.whenReady().then(() => {
    process.env.DNS_PULSE_DESKTOP = '1';
    process.env.DNS_PULSE_VERSION = app.getVersion();
    process.env.HOST = '127.0.0.1';

    const savedPort = readSavedPort();
    if (savedPort) process.env.PORT = String(savedPort);

    server = require('../server');
    server.once('listening', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        showStartupError(new Error('Локальный интерфейс приложения недоступен.'));
        return;
      }
      try {
        savePort(address.port);
      } catch (error) {
        console.warn('Не удалось сохранить порт интерфейса:', error.message);
      }
      createMainWindow(address.port);
    });
    server.once('startup-error', showStartupError);
  });

  app.on('before-quit', () => {
    if (server?.listening) server.close();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('activate', () => {
    if (mainWindow) {
      mainWindow.show();
      return;
    }
    if (server?.listening) createMainWindow(server.address().port);
  });
}
