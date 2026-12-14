'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');

const executable = path.resolve('dist', 'DNS.Pulse.exe');
const STARTUP_TIMEOUT_MS = 180_000;
const REQUEST_TIMEOUT_MS = 3_000;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function get(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: pathname }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error(`Timeout requesting ${pathname}`)));
    request.on('error', reject);
  });
}

function postJson(port, pathname, value, timeoutMs = REQUEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(value);
    const request = http.request({
      hostname: '127.0.0.1',
      port,
      path: pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error(`Timeout requesting ${pathname}`)));
    request.on('error', reject);
    request.end(body);
  });
}

function terminateWindowsProcessTree(pid) {
  return new Promise((resolve) => {
    const killer = spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    killer.once('error', resolve);
    killer.once('exit', resolve);
  });
}

async function stopChild(child) {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32') await terminateWindowsProcessTree(child.pid);
  else child.kill('SIGTERM');
  if (child.exitCode === null) {
    await Promise.race([once(child, 'exit').catch(() => {}), delay(5000)]);
  }
  if (child.exitCode === null) child.kill('SIGKILL');
}

async function main() {
  if (!fs.existsSync(executable)) throw new Error(`Missing packaged executable: ${executable}`);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'dns-pulse-smoke-'));
  const readyFile = path.join(userData, `ready-${randomUUID()}.json`);
  const child = spawn(executable, [], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DNS_PULSE_SMOKE_FILE: readyFile,
      DNS_PULSE_USER_DATA: userData,
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  let spawnError = null;
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  child.once('error', (error) => { spawnError = error; });

  try {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    let marker = null;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error(`DNS.Pulse.exe exited with code ${child.exitCode}. ${output}`);
      if (fs.existsSync(readyFile)) {
        try {
          marker = JSON.parse(fs.readFileSync(readyFile, 'utf8'));
          break;
        } catch {
          // Wait for the marker file to finish writing.
        }
      }
      await delay(250);
    }
    if (!marker?.loaded) {
      throw new Error(`Desktop window did not load within ${STARTUP_TIMEOUT_MS} ms. Process output: ${output || '(empty)'}`);
    }
    if (!marker.languageSwitchWorks) throw new Error('Russian/English language switching failed inside the desktop window.');
    if (!marker.defaultConcurrencyWorks) throw new Error('The fresh desktop profile did not select the faster 16-server default.');
    if (!marker.versionVisible) throw new Error(`The app version is not shown in the desktop UI (API expected ${marker.expectedVersion || 'none'}, UI displayed ${marker.displayedVersion || 'empty'}).`);
    if (!marker.externalIpVisible) throw new Error('The public IP field is missing from the desktop UI.');
    if (!marker.updateControlsVisible) throw new Error('The desktop update-check status and manual controls are missing.');
    if (!marker.updateBridgeAvailable) throw new Error('The secure preload bridge for update checking and release links is missing.');
    if (!marker.providerGroupingWorks) throw new Error('DNS addresses from one provider are not grouped together.');
    if (!marker.brandIconLoaded) throw new Error('The DNS Pulse app icon did not load in the desktop UI.');
    if (!marker.brandAuthorVisible) throw new Error('The exact Max_Haswell author credit is missing from the desktop header.');
    if (!marker.headerSortWorks) throw new Error('The ICMP and DNS column-header sort controls did not switch direction.');
    if (!marker.providerIconsLoaded) throw new Error(`One or more DNS provider logos did not load in the desktop UI: ${JSON.stringify(marker.providerIconFailures || [])}.`);
    if (!marker.internetProviderParsingWorks) throw new Error('ISP provider names from the supported lookup response formats were not recognized.');
    if (!marker.networkLookupsFinished) throw new Error(`Network-profile fields remained pending after their deadline: ${JSON.stringify({ values: marker.networkProfileValues || [], diagnostics: marker.networkProfileDiagnostics || null })}.`);
    if (!marker.initialTestFinished) throw new Error(`The first automatic DNS test did not finish within its deadline; ${marker.initialTestResultGroups || 0}/${marker.expectedProviderGroups || 0} provider rows were visible.`);
    if (marker.initialTestResultGroups !== marker.expectedProviderGroups) throw new Error(`The first automatic DNS test rendered ${marker.initialTestResultGroups} provider groups instead of ${marker.expectedProviderGroups}.`);

    const origin = new URL(marker.url);
    if (origin.hostname !== '127.0.0.1' || !origin.port) throw new Error(`Unexpected desktop UI address: ${marker.url}`);
    const port = Number(origin.port);
    const info = await get(port, '/api/info');
    const page = await get(port, '/');
    const styles = await get(port, '/styles.css');
    const script = await get(port, '/app.js');
    const advancedScript = await get(port, '/advanced.js');
    const appIcon = await get(port, '/app-icon.svg');
    const providerIcon = await get(port, '/icons/cloudflare.svg');
    const gcoreProviderIcon = await get(port, '/icons/gcore.svg');
    const genericProviderIcon = await get(port, '/icons/dns.svg');
    const additionalProviderIcons = await Promise.all(
      ['comss', 'controld', 'alternate-dns', 'neustar', 'dnswatch', 'safesurfer', 'freenom']
        .map((name) => get(port, `/icons/${name}.svg`)),
    );
    const networkProfile = await get(port, '/api/network-profile');
    const networkProfileData = networkProfile.statusCode === 200 ? JSON.parse(networkProfile.body) : null;
    const streamedTest = await postJson(port, '/api/test', {
      stream: true,
      servers: [{ name: 'Timeout smoke test', address: '192.0.2.1' }],
      settings: { domain: 'example.com', recordType: 'A', timeoutMs: 1000, attempts: 1, concurrency: 1, mode: 'dns' },
    }, 20_000);
    const unconfirmedAxfr = await postJson(port, '/api/domain-tools/axfr', { domain: 'example.com' });
    const streamedEvents = streamedTest.body.trim().split(/\r?\n/).map((line) => JSON.parse(line));
    const infoData = info.statusCode === 200 ? JSON.parse(info.body) : null;

    if (
      !/^\d+\.\d+\.\d+$/.test(infoData?.version || '') ||
      page.statusCode !== 200 ||
      !page.body.includes('languageEnButton') ||
      !page.body.includes('networkNotice') ||
      !page.body.includes('advanced.js') ||
      !page.body.includes('appVersion') ||
      !page.body.includes('Автор: Max_Haswell') ||
      !page.body.includes('data-sort-key="ping"') ||
      !page.body.includes('externalIpValue') ||
      page.body.includes('networkProfileSource') ||
      !page.body.includes('DNS Pulse') ||
      styles.statusCode !== 200 ||
      !styles.body.includes('.advanced-suite') ||
      !styles.body.includes('.language-switch') ||
      !styles.body.includes('.network-notice') ||
      !styles.body.includes('.provider-logo') ||
      !styles.body.includes('.brand-author') ||
      !styles.body.includes('.table-sort-button') ||
      !styles.body.includes('.result-stack') ||
      script.statusCode !== 200 ||
      !script.body.includes('DNS Server Tester') ||
      !script.body.includes('api64.ipify.org') ||
      !script.body.includes('groupResultsByProvider') ||
      !script.body.includes('readStreamedTestResponse') ||
      !script.body.includes('networkNoDnsNoPingHttps') ||
      advancedScript.statusCode !== 200 ||
      !advancedScript.body.includes('historyDnsChart') ||
      !advancedScript.body.includes('/api/secure-dns-test') ||
      !advancedScript.body.includes('domainLabTitle') ||
      !advancedScript.body.includes('/api/domain-tools/audit') ||
      !advancedScript.body.includes('/api/domain-tools/failover') ||
      !advancedScript.body.includes('/api/domain-tools/axfr') ||
      !advancedScript.body.includes('domainAxfrConfirmed') ||
      !styles.body.includes('.advanced-domain-grid') ||
      unconfirmedAxfr.statusCode !== 400 ||
      appIcon.statusCode !== 200 ||
      !appIcon.body.includes('<svg') ||
      providerIcon.statusCode !== 200 ||
      !providerIcon.body.includes('<svg') ||
      gcoreProviderIcon.statusCode !== 200 ||
      !gcoreProviderIcon.body.includes('<svg') ||
      genericProviderIcon.statusCode !== 200 ||
      !genericProviderIcon.body.includes('<svg') ||
      additionalProviderIcons.some((icon) => icon.statusCode !== 200 || !icon.body.includes('<svg'))
    ) {
      throw new Error(`Desktop smoke checks failed: API ${info.statusCode}, page ${page.statusCode}, stylesheet ${styles.statusCode}, script ${script.statusCode}.`);
    }

    if (
      networkProfile.statusCode !== 200 ||
      !Array.isArray(networkProfileData?.systemDnsServers) ||
      !networkProfileData.upstreamResolver ||
      !Array.isArray(networkProfileData.upstreamResolver.addresses)
    ) {
      throw new Error(`Network profile did not return a bounded, valid response: HTTP ${networkProfile.statusCode}.`);
    }

    const streamTypes = streamedEvents.map((event) => event.type);
    const streamResult = streamedEvents.find((event) => event.type === 'result')?.result;
    if (
      streamedTest.statusCode !== 200 ||
      !String(streamedTest.headers['content-type'] || '').includes('application/x-ndjson') ||
      streamTypes.join(',') !== 'start,result,done' ||
      !streamResult?.dns?.tested
    ) {
      throw new Error(`DNS test did not stream a complete bounded result: HTTP ${streamedTest.statusCode}; events ${streamTypes.join(',') || '(none)'}.`);
    }

    console.log('Portable Windows desktop app opened its embedded UI, switched RU/EN, resolved every network-profile loading state, completed its first automatic DNS test, loaded provider icons, streamed a DNS timeout result, enforced the AXFR consent gate, and served the versioned local API successfully.');
  } finally {
    await stopChild(child);
    try {
      fs.rmSync(userData, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 });
    } catch (error) {
      if (!['EBUSY', 'EPERM', 'ENOTEMPTY'].includes(error.code)) throw error;
      console.warn(`Windows kept the temporary smoke-test profile locked; leaving it for runner cleanup: ${error.message}`);
    }
  }
}

main().catch((error) => {
  const message = error.stack || error.message || String(error);
  console.error(message);
  console.error(`::error title=Windows desktop smoke test::${message.replace(/[\r\n]/g, ' ')}`);
  process.exitCode = 1;
});
