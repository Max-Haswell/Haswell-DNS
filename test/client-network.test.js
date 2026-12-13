'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const APP_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

function loadClientFunction(name, nextName, extraGlobals = {}) {
  const startMarkers = [`async function ${name}(`, `function ${name}(`];
  const starts = startMarkers.map((marker) => APP_SOURCE.indexOf(marker)).filter((index) => index >= 0);
  const endMarkers = [`\nasync function ${nextName}(`, `\nfunction ${nextName}(`];
  const ends = endMarkers
    .map((marker) => APP_SOURCE.indexOf(marker))
    .filter((index) => index >= 0);
  const start = starts.length ? Math.min(...starts) : -1;
  const end = ends.filter((index) => index > start).sort((a, b) => a - b)[0] ?? -1;
  assert.notEqual(start, -1, `Missing ${name} in public/app.js`);
  assert.notEqual(end, -1, `Missing ${nextName} after ${name} in public/app.js`);

  const context = vm.createContext({
    AbortController,
    Promise,
    TextDecoder,
    Uint8Array,
    clearTimeout,
    setTimeout,
    t: (key) => key,
    ...extraGlobals,
  });
  vm.runInContext(APP_SOURCE.slice(start, end), context, { filename: 'public/app.js' });
  return context[name];
}

test('JSON requests settle at their deadline even when fetch ignores abort', async () => {
  let observedSignal;
  const requestJson = loadClientFunction('requestJson', 'loadAppInfo', {
    fetch: (_url, options) => {
      observedSignal = options.signal;
      return new Promise(() => {});
    },
  });

  const startedAt = Date.now();
  await assert.rejects(requestJson('/stalled', {}, 40), (error) => error.message === 'requestTimedOut');

  assert.equal(observedSignal.aborted, true);
  assert.ok(Date.now() - startedAt < 1000, 'a stalled request should not keep the UI waiting');
});

test('profile watchdog changes unresolved fields to unavailable instead of leaving spinners', async () => {
  const profileState = {
    profileDeadlineTimer: null,
    profileRequestId: 3,
    networkProfile: null,
    externalIpChecked: false,
    externalIp: null,
    internetProvider: null,
    profileLoading: true,
  };
  let renders = 0;
  const armNetworkProfileDeadline = loadClientFunction('armNetworkProfileDeadline', 'clearNetworkProfileDeadline', {
    state: profileState,
    renderNetworkProfile: () => { renders += 1; },
  });

  armNetworkProfileDeadline(3, 25);
  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(profileState.networkProfile.error, true);
  assert.equal(profileState.externalIpChecked, true);
  assert.equal(profileState.profileLoading, false);
  assert.equal(profileState.profileDeadlineTimer, null);
  assert.equal(renders, 1);
});

test('streamed NDJSON results render in server order when chunks split between events', async () => {
  const readStreamedTestResponse = loadClientFunction('readStreamedTestResponse', 'runTest');
  const events = [
    { type: 'start', total: 2 },
    { type: 'result', index: 1, result: { address: '9.9.9.9' } },
    { type: 'result', index: 0, result: { address: '1.1.1.1' } },
    { type: 'done', durationMs: 42, checkedAt: '2026-12-13T00:00:00.000Z' },
  ];
  const payload = Buffer.from(`${events.map((event) => JSON.stringify(event)).join('\n')}\n`);
  const chunks = [payload.subarray(0, 19), payload.subarray(19, 53), payload.subarray(53)];
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  }));
  const progress = [];

  const result = await readStreamedTestResponse(response, 2, (partialResults) => {
    progress.push(Array.from(partialResults, (item) => item.address));
  });

  assert.deepEqual(Array.from(result.results, (item) => item.address), ['1.1.1.1', '9.9.9.9']);
  assert.deepEqual(progress, [['9.9.9.9'], ['1.1.1.1', '9.9.9.9']]);
  assert.equal(result.durationMs, 42);
});
