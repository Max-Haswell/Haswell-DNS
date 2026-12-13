'use strict';

const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const executable = path.resolve('dist', 'DNS-Pulse.exe');
const STARTUP_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 2_000;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function get(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: pathname }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error(`Timeout requesting ${pathname}`)));
    request.on('error', reject);
  });
}

async function main() {
  if (!fs.existsSync(executable)) throw new Error(`Missing packaged executable: ${executable}`);
  const port = await findFreePort();
  const child = spawn(executable, [], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), DNS_PULSE_NO_BROWSER: '1' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  let lastFailure = 'HTTP server has not responded yet';
  let spawnError = null;
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  child.once('error', (error) => { spawnError = error; });

  try {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error(`DNS-Pulse.exe exited with code ${child.exitCode}. ${output}`);

      try {
        const info = await get(port, '/api/info');
        const page = await get(port, '/');
        const styles = await get(port, '/styles.css');
        const infoData = info.statusCode === 200 ? JSON.parse(info.body) : null;
        if (
          infoData?.hostname &&
          page.statusCode === 200 &&
          page.body.includes('DNS Pulse') &&
          styles.statusCode === 200 &&
          styles.body.includes('.page-shell')
        ) {
          console.log('Portable Windows executable served the UI, stylesheet, and IP-detection API successfully.');
          return;
        }
        lastFailure = `HTTP responses: API ${info.statusCode}, page ${page.statusCode}, stylesheet ${styles.statusCode}`;
      } catch (error) {
        lastFailure = error.message;
        if (Date.now() >= deadline) throw new Error(`${lastFailure}\nProcess output: ${output || '(empty)'}`);
      }
      await delay(300);
    }
    throw new Error(`DNS-Pulse.exe did not become ready within ${STARTUP_TIMEOUT_MS} ms. Last check: ${lastFailure}. Process output: ${output || '(empty)'}`);
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([once(child, 'exit'), delay(3000)]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
  }
}

main().catch((error) => {
  const message = error.stack || error.message || String(error);
  console.error(message);
  console.error(`::error title=Windows portable smoke test::${message.replace(/[\r\n]/g, ' ')}`);
  process.exitCode = 1;
});
