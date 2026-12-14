'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const vm = require('node:vm');
const dnsProbe = require('../lib/dns-probe');

const SERVER_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

function loadQueryDnsRepeated() {
  const start = SERVER_SOURCE.indexOf('async function queryDnsRepeated(');
  const end = SERVER_SOURCE.indexOf('\nasync function queryDnsWithTcpFallback(', start);
  assert.notEqual(start, -1, 'Missing queryDnsRepeated in server.js');
  assert.notEqual(end, -1, 'Missing queryDnsWithTcpFallback after queryDnsRepeated');
  const context = vm.createContext({
    ...dnsProbe,
    getDnsRetryDelayMs: () => 0,
    median: (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return context.queryDnsRepeated;
}

function loadMapLimitAdaptive() {
  const start = SERVER_SOURCE.indexOf('async function mapLimitAdaptive(');
  const end = SERVER_SOURCE.indexOf('\nasync function streamTestResults(', start);
  assert.notEqual(start, -1, 'Missing mapLimitAdaptive in server.js');
  assert.notEqual(end, -1, 'Missing streamTestResults after mapLimitAdaptive');
  const context = vm.createContext({ nextAdaptiveConcurrency: dnsProbe.nextAdaptiveConcurrency });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return context.mapLimitAdaptive;
}

function runQueryDnsTcpTimeout(connectImmediately) {
  const start = SERVER_SOURCE.indexOf('function queryDnsTcp(');
  const end = SERVER_SOURCE.indexOf('\nfunction getTlsCertificateDetails(', start);
  assert.notEqual(start, -1, 'Missing queryDnsTcp in server.js');
  assert.notEqual(end, -1, 'Missing getTlsCertificateDetails after queryDnsTcp');
  const socket = new EventEmitter();
  socket.setNoDelay = () => {};
  socket.write = (_packet, callback) => callback?.(null);
  socket.destroy = () => {};
  const context = vm.createContext({
    Buffer,
    process,
    dnsQueryRateLimiter: async () => {},
    setTimeout,
    clearTimeout,
    net: {
      isIP: () => 4,
      createConnection: () => {
        if (connectImmediately) queueMicrotask(() => socket.emit('connect'));
        return socket;
      },
    },
    makeDnsQuery: () => ({ packet: Buffer.alloc(12), id: 7 }),
    frameDnsTcpQuery: () => Buffer.alloc(14),
    parseDnsResponse: () => null,
    dnsFailure: (error, errorCode) => ({ tested: true, responded: false, error, errorCode }),
    networkErrorDetails: (error) => ({ error: error.message, errorCode: error.code || 'SOCKET_ERROR' }),
  });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return context.queryDnsTcp('192.0.2.1', { domain: 'example.test', recordType: 'A', timeoutMs: 10 });
}

function loadQueryDnsWithTcpFallback(responses) {
  const start = SERVER_SOURCE.indexOf('async function queryDnsWithTcpFallback(');
  const end = SERVER_SOURCE.indexOf('\nasync function probeServer(', start);
  assert.notEqual(start, -1, 'Missing queryDnsWithTcpFallback in server.js');
  assert.notEqual(end, -1, 'Missing probeServer after queryDnsWithTcpFallback');
  const responseQueue = [...responses];
  const calls = [];
  const context = vm.createContext({
    queryDns: () => {},
    queryDnsTcp: () => {},
    queryDnsRepeated: async (...args) => {
      calls.push(args[3]);
      if (!responseQueue.length) throw new Error('Missing mocked DNS result.');
      return responseQueue.shift();
    },
  });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return { calls, queryDnsWithTcpFallback: context.queryDnsWithTcpFallback };
}

test('adaptive scan batches obey the configured parallel-server ceiling', async () => {
  const mapLimitAdaptive = loadMapLimitAdaptive();
  let active = 0;
  let maximumActive = 0;
  const completed = [];
  const result = await mapLimitAdaptive(
    [0, 1, 2, 3, 4, 5],
    2,
    async (item) => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return { item, dns: { tested: true, responded: true, ms: 10 } };
    },
    (_entry, index) => completed.push(index),
    1000,
    'both',
  );

  assert.equal(maximumActive, 2);
  assert.equal(result.maxConcurrencyUsed <= 2, true);
  assert.deepEqual(Array.from(result.results, (entry) => entry.item), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(completed, [0, 1, 2, 3, 4, 5]);
  assert.ok(result.concurrencyHistory.length >= 3);
});

test('a scan can launch every selected server in one parallel wave', async () => {
  const mapLimitAdaptive = loadMapLimitAdaptive();
  const entries = Array.from({ length: 24 }, (_, item) => item);
  let active = 0;
  let maximumActive = 0;
  const result = await mapLimitAdaptive(
    entries,
    96,
    async (item) => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return { item, dns: { tested: true, responded: true, ms: 10 } };
    },
    () => {},
    1000,
    'both',
  );

  assert.equal(maximumActive, entries.length);
  assert.equal(result.maxConcurrencyUsed, entries.length);
  assert.equal(result.concurrencyHistory.length, 1);
});

test('parallel resolver results stream as each server completes instead of waiting for the slowest batch member', async () => {
  const mapLimitAdaptive = loadMapLimitAdaptive();
  let finishSlow;
  let markFastVisible;
  const slowGate = new Promise((resolve) => { finishSlow = resolve; });
  const fastVisible = new Promise((resolve) => { markFastVisible = resolve; });
  const completed = [];
  const run = mapLimitAdaptive(
    ['slow', 'fast'],
    2,
    async (item) => {
      if (item === 'slow') await slowGate;
      else await new Promise((resolve) => setTimeout(resolve, 5));
      return { item, dns: { tested: true, responded: true, ms: 10 } };
    },
    (_result, index) => {
      completed.push(index);
      if (index === 1) markFastVisible();
    },
    1000,
    'dns',
  );
  const fastWasStreamedEarly = await Promise.race([
    fastVisible.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 100)),
  ]);
  finishSlow();
  const result = await run;

  assert.equal(fastWasStreamedEarly, true);
  assert.deepEqual(completed, [1, 0]);
  assert.deepEqual(Array.from(result.results, (entry) => entry.item), ['slow', 'fast']);
});

test('TCP DNS timeouts distinguish an unfinished connection from a missing DNS response', async () => {
  const connectTimeout = await runQueryDnsTcpTimeout(false);
  const responseTimeout = await runQueryDnsTcpTimeout(true);

  assert.equal(connectTimeout.errorCode, 'TCP_CONNECT_TIMEOUT');
  assert.match(connectTimeout.error, /соединение не установлено/);
  assert.equal(responseTimeout.errorCode, 'TCP_RESPONSE_TIMEOUT');
  assert.match(responseTimeout.error, /соединение установлено/);
});

test('repeated UDP DNS measurements prefer a complete reply over an earlier truncated one', async () => {
  const queryDnsRepeated = loadQueryDnsRepeated();
  const measurements = [
    { responded: true, rcode: 0, truncated: true, ms: 4, answers: [] },
    { responded: true, rcode: 0, truncated: false, ms: 7, answerCount: 1, answers: [{ name: 'example.com', type: 'A', ttl: 60, data: '192.0.2.5' }] },
  ];
  const result = await queryDnsRepeated('1.1.1.1', { attempts: 2, timeoutMs: 1000, adaptiveTimeout: false }, async () => measurements.shift(), 'udp');

  assert.equal(result.responded, true);
  assert.equal(result.truncated, false);
  assert.equal(result.ms, 5.5);
  assert.equal(result.answerCount, 1);
  assert.equal(result.resolutionSucceeded, false);
  assert.equal(result.mixedResults, true);
  assert.deepEqual({ ...result.replyOutcomes }, { TRUNCATED: 1, RESOLVED: 1 });
});

test('keeps warm-up latency outside the median and retries only a transient sample failure', async () => {
  const queryDnsRepeated = loadQueryDnsRepeated();
  const measurements = [
    { responded: true, rcode: 0, answerCount: 1, ms: 999, answers: [] },
    { responded: false, errorCode: 'TIMEOUT', error: 'UDP timeout' },
    { responded: true, rcode: 0, answerCount: 1, resolutionSucceeded: true, ms: 10, answers: [] },
    { responded: true, rcode: 0, answerCount: 1, resolutionSucceeded: true, ms: 30, answers: [] },
  ];
  let calls = 0;
  const result = await queryDnsRepeated('192.0.2.19', {
    attempts: 2,
    timeoutMs: 1000,
    adaptiveTimeout: false,
    warmup: true,
  }, async () => {
    calls += 1;
    return measurements.shift();
  }, 'udp');

  assert.equal(calls, 4);
  assert.equal(result.ms, 20);
  assert.deepEqual(Array.from(result.samplesMs), [10, 30]);
  assert.equal(result.jitterMs, 20);
  assert.equal(result.p95Ms, 30);
  assert.equal(result.retryCount, 1);
  assert.equal(result.networkQueries, 4);
  assert.equal(result.warmup.ms, 999);
  assert.equal(result.resolutionSucceeded, true);
});

test('does not retry final DNS RCODE answers such as NXDOMAIN', async () => {
  const queryDnsRepeated = loadQueryDnsRepeated();
  let calls = 0;
  const result = await queryDnsRepeated('192.0.2.20', {
    attempts: 1,
    timeoutMs: 1000,
    adaptiveTimeout: false,
  }, async () => {
    calls += 1;
    return { responded: true, rcode: 3, rcodeName: 'NXDOMAIN', answerCount: 0, ms: 12, errorCode: 'RCODE_3' };
  }, 'udp');

  assert.equal(calls, 1);
  assert.equal(result.responded, true);
  assert.equal(result.resolutionSucceeded, false);
  assert.equal(result.rcodeName, 'NXDOMAIN');
  assert.equal(result.retryCount, 0);
});

test('marks inconsistent repeated DNS outcomes as partial instead of reporting success', async () => {
  const queryDnsRepeated = loadQueryDnsRepeated();
  const measurements = [
    { responded: true, rcode: 0, answerCount: 1, resolutionSucceeded: true, ms: 8 },
    { responded: true, rcode: 2, rcodeName: 'SERVFAIL', answerCount: 0, resolutionSucceeded: false, ms: 30, errorCode: 'RCODE_2' },
  ];
  const result = await queryDnsRepeated('192.0.2.21', {
    attempts: 2,
    timeoutMs: 1000,
    adaptiveTimeout: false,
  }, async () => measurements.shift(), 'udp');

  assert.equal(result.responded, true);
  assert.equal(result.resolutionSucceeded, false);
  assert.equal(result.mixedResults, true);
  assert.deepEqual({ ...result.replyOutcomes }, { RESOLVED: 1, SERVFAIL: 1 });
});

test('keeps UDP and TCP independent and marks a one-sided transport failure as partial', async () => {
  const source = SERVER_SOURCE;
  const start = source.indexOf('async function queryDnsWithTcpFallback(');
  const end = source.indexOf('\nfunction makeRouteUnavailableMetric(', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const calls = [];
  const context = vm.createContext({
    queryDns: () => {},
    queryDnsTcp: () => {},
    queryDnsRepeated: async (_address, _settings, _query, transport) => {
      calls.push(transport);
      return transport === 'udp'
        ? { tested: true, responded: true, resolutionSucceeded: true, rcode: 0, answerCount: 1, ms: 8, transport: 'udp' }
        : { tested: true, responded: false, resolutionSucceeded: false, errorCode: 'TCP_CONNECT_TIMEOUT', transport: 'tcp' };
    },
  });
  vm.runInContext(source.slice(start, end), context, { filename: 'server.js' });
  const result = await context.queryDnsWithTcpFallback('1.1.1.1', { attempts: 1, transportMode: 'independent' });

  assert.deepEqual(calls, ['udp', 'tcp']);
  assert.equal(result.transportMode, 'independent');
  assert.equal(result.transportChecks.udp.responded, true);
  assert.equal(result.transportChecks.tcp.responded, false);
  assert.equal(result.udpFallback, undefined);
  assert.equal(result.transportInconsistent, true);
  assert.equal(result.mixedResults, true);
  assert.equal(result.resolutionSucceeded, false);
});

test('flags contradictory complete UDP and TCP answers instead of silently choosing one', async () => {
  const { queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: true, resolutionSucceeded: false, rcode: 3, rcodeName: 'NXDOMAIN', answerCount: 0, transport: 'udp' },
    { responded: true, resolutionSucceeded: true, rcode: 0, rcodeName: 'NOERROR', answerCount: 1, transport: 'tcp' },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1, transportMode: 'independent' });

  assert.equal(result.transportMode, 'independent');
  assert.equal(result.responded, true);
  assert.equal(result.transportInconsistent, true);
  assert.equal(result.resolutionSucceeded, false);
  assert.equal(result.transportChecks.udp.rcodeName, 'NXDOMAIN');
  assert.equal(result.transportChecks.tcp.rcodeName, 'NOERROR');
});

test('does not use TCP fallback for a final negative DNS response', async () => {
  const { calls, queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: true, resolutionSucceeded: false, rcode: 3, rcodeName: 'NXDOMAIN', transport: 'udp' },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.deepEqual(calls, ['udp']);
  assert.equal(result.responded, true);
  assert.equal(result.rcodeName, 'NXDOMAIN');
  assert.equal(result.tcpFallback, undefined);
});

test('falls back to TCP when every UDP attempt times out', async () => {
  const { calls, queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: false, errorCode: 'TIMEOUT', error: 'UDP timeout', retryCount: 1, networkQueries: 2, effectiveTimeoutMs: 1500, replyOutcomes: { TIMEOUT: 1 } },
    { responded: true, truncated: false, transport: 'tcp', rcode: 0, ms: 18, samplesMs: [18], p95Ms: 18, answerCount: 1, retryCount: 0, networkQueries: 1, effectiveTimeoutMs: 1000, replyOutcomes: { RESOLVED: 1 } },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.deepEqual(calls, ['udp', 'tcp']);
  assert.equal(result.responded, true);
  assert.equal(result.transport, 'tcp');
  assert.equal(result.udpFallback.responded, false);
  assert.equal(result.udpFallback.reason, 'NO_UDP_RESPONSE');
  assert.equal(result.udpFallback.errorCode, 'TIMEOUT');
  assert.equal(result.udpFallback.effectiveTimeoutMs, 1500);
  assert.deepEqual({ ...result.udpFallback.replyOutcomes }, { TIMEOUT: 1 });
});

test('falls back to TCP when the UDP answer has the DNS truncation flag', async () => {
  const { calls, queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: true, truncated: true, transport: 'udp', rcode: 0, ms: 5 },
    { responded: true, truncated: false, transport: 'tcp', rcode: 0, ms: 14 },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.deepEqual(calls, ['udp', 'tcp']);
  assert.equal(result.transport, 'tcp');
  assert.equal(result.udpFallback.responded, true);
  assert.equal(result.udpFallback.truncated, true);
  assert.equal(result.udpFallback.reason, 'TRUNCATED_RESPONSE');
});

test('does not open TCP after a complete UDP response', async () => {
  const { calls, queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: true, truncated: false, transport: 'udp', rcode: 0, ms: 8 },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.deepEqual(calls, ['udp']);
  assert.equal(result.transport, 'udp');
  assert.equal(result.udpFallback, undefined);
});

test('preserves separate UDP and TCP error codes when both transports fail', async () => {
  const { queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: false, errorCode: 'TIMEOUT', error: 'UDP/53 timeout' },
    { responded: false, errorCode: 'TCP_CONNECT_TIMEOUT', error: 'TCP/53 connect timeout' },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.equal(result.responded, false);
  assert.equal(result.errorCode, 'TIMEOUT');
  assert.equal(result.error, 'UDP/53 timeout');
  assert.equal(result.tcpFallback.errorCode, 'TCP_CONNECT_TIMEOUT');
  assert.equal(result.tcpFallback.error, 'TCP/53 connect timeout');
});

test('keeps the truncated UDP result and reports the failed TCP retry', async () => {
  const { queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: true, truncated: true, transport: 'udp', rcode: 0, ms: 5 },
    { responded: false, errorCode: 'ECONNREFUSED', error: 'TCP refused' },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.equal(result.responded, true);
  assert.equal(result.truncated, true);
  assert.equal(result.transport, 'udp');
  assert.equal(result.tcpFallback.responded, false);
  assert.equal(result.tcpFallback.errorCode, 'ECONNREFUSED');
});

function loadTlsCertificateDetails() {
  const start = SERVER_SOURCE.indexOf('function getTlsCertificateDetails(');
  const end = SERVER_SOURCE.indexOf('\nfunction inspectTlsCertificate(', start);
  assert.notEqual(start, -1, 'Missing getTlsCertificateDetails');
  assert.notEqual(end, -1, 'Missing inspectTlsCertificate after certificate helper');
  const context = vm.createContext({ tls: require('node:tls'), Date });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return context.getTlsCertificateDetails;
}

test('TLS certificate diagnostics include SAN, trust chain, issuer, dates, and hostname mismatch', () => {
  const getTlsCertificateDetails = loadTlsCertificateDetails();
  const root = {
    subject: { CN: 'Example Root CA' },
    issuer: { CN: 'Example Root CA' },
    valid_from: new Date(Date.now() - 86_400_000).toUTCString(),
    valid_to: new Date(Date.now() + 365 * 86_400_000).toUTCString(),
    fingerprint256: 'AA:BB:CC:DD',
  };
  root.issuerCertificate = root;
  const leaf = {
    subject: { CN: 'resolver.example.com' },
    issuer: { CN: 'Example Root CA' },
    subjectaltname: 'DNS:resolver.example.com, DNS:*.example.net',
    valid_from: new Date(Date.now() - 86_400_000).toUTCString(),
    valid_to: new Date(Date.now() + 30 * 86_400_000).toUTCString(),
    fingerprint256: '11:22:33:44',
    issuerCertificate: root,
  };
  const details = getTlsCertificateDetails({
    authorized: true,
    authorizationError: null,
    getPeerCertificate: () => leaf,
  }, 'resolver.example.com');
  assert.equal(details.valid, true);
  assert.equal(details.hostnameValid, true);
  assert.equal(details.chainValid, true);
  assert.equal(details.chainLength, 2);
  assert.deepEqual(Array.from(details.subjectAltNames), ['DNS:resolver.example.com', 'DNS:*.example.net']);
  assert.equal(details.issuer, 'Example Root CA');
  assert.equal(details.fingerprint256, '11:22:33:44');

  const mismatch = getTlsCertificateDetails({
    authorized: false,
    authorizationError: 'ERR_TLS_CERT_ALTNAME_INVALID',
    getPeerCertificate: () => leaf,
  }, 'wrong.example.org');
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.hostnameValid, false);
  assert.equal(mismatch.chainValid, true);
  assert.equal(mismatch.hostnameError, 'ERR_TLS_CERT_ALTNAME_INVALID');
});
