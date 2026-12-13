'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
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
