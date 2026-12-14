'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const vm = require('node:vm');

const SERVER_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

function loadQueryDnsRepeated() {
  const start = SERVER_SOURCE.indexOf('async function queryDnsRepeated(');
  const end = SERVER_SOURCE.indexOf('\nasync function queryDnsWithTcpFallback(', start);
  assert.notEqual(start, -1, 'Missing queryDnsRepeated in server.js');
  assert.notEqual(end, -1, 'Missing queryDnsWithTcpFallback after queryDnsRepeated');
  const context = vm.createContext({
    median: (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
  });
  vm.runInContext(SERVER_SOURCE.slice(start, end), context, { filename: 'server.js' });
  return context.queryDnsRepeated;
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
  const result = await queryDnsRepeated('1.1.1.1', { attempts: 2 }, async () => measurements.shift(), 'udp');

  assert.equal(result.responded, true);
  assert.equal(result.truncated, false);
  assert.equal(result.ms, 5.5);
  assert.equal(result.answerCount, 1);
});

test('falls back to TCP when every UDP attempt times out', async () => {
  const { calls, queryDnsWithTcpFallback } = loadQueryDnsWithTcpFallback([
    { responded: false, errorCode: 'TIMEOUT', error: 'UDP timeout' },
    { responded: true, truncated: false, transport: 'tcp', rcode: 0, ms: 18 },
  ]);
  const result = await queryDnsWithTcpFallback('1.1.1.1', { attempts: 1 });

  assert.deepEqual(calls, ['udp', 'tcp']);
  assert.equal(result.responded, true);
  assert.equal(result.transport, 'tcp');
  assert.equal(result.udpFallback.responded, false);
  assert.equal(result.udpFallback.reason, 'NO_UDP_RESPONSE');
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
