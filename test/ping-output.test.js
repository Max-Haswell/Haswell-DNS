'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPingResult, parsePingOutput } = require('../lib/ping-output');

test('parses English Windows ping output', () => {
  const output = Buffer.from('Reply from 1.1.1.1: bytes=32 time=14ms TTL=58\r\n');
  const result = createPingResult(null, output, 1, 'win32');

  assert.equal(result.reachable, true);
  assert.equal(result.ms, 14);
  assert.equal(result.replies, 1);
});

test('decodes Russian CP866 output and preserves sub-millisecond replies', () => {
  const output = Buffer.from('juKipeIgruIgMS4xLjEuMTog56jhq64goaCp4j0zMiCi4KWs7zwxrOEgVFRMPTU4DQo=', 'base64');
  const result = createPingResult(null, output, 1, 'win32');

  assert.equal(result.reachable, true);
  assert.equal(result.ms, 0.5);
  assert.equal(result.display, '<1 ms');
});

test('decodes Russian CP1251 output', () => {
  const output = Buffer.from('zvLi5fIg7vIgMS4xLjEuMTog9+jx6+4g4eDp8j0zMiDi8OXs/z0xNOzxIFRUTD01OA0K', 'base64');
  const parsed = parsePingOutput(output, 'win32');

  assert.equal(parsed.replyLines.length, 1);
  assert.equal(parsed.samples[0].ms, 14);
});

test('uses median RTT and preserves the range for repeated ping replies', () => {
  const output = Buffer.from([
    'Reply from 1.1.1.1: bytes=32 time=2ms TTL=58',
    'Reply from 1.1.1.1: bytes=32 time=100ms TTL=58',
    'Reply from 1.1.1.1: bytes=32 time=14ms TTL=58',
  ].join('\r\n'));
  const result = createPingResult(null, output, 3, 'win32');

  assert.equal(result.ms, 14);
  assert.equal(result.minMs, 2);
  assert.equal(result.maxMs, 100);
  assert.equal(result.replies, 3);
  assert.equal(result.jitterMs, 98);
  assert.equal(result.lossPercent, 0);
});

test('reports packet loss from successful ICMP replies and all-lost attempts', () => {
  const partialOutput = Buffer.from([
    'Reply from 1.1.1.1: bytes=32 time=12ms TTL=58',
    'Reply from 1.1.1.1: bytes=32 time=18ms TTL=58',
  ].join('\r\n'));
  const partial = createPingResult(null, partialOutput, 4, 'win32');
  const error = Object.assign(new Error('ping exited with status 1'), { code: 1 });
  const lost = createPingResult(error, Buffer.from('Request timed out.'), 4, 'win32');

  assert.equal(partial.lossPercent, 50);
  assert.equal(partial.jitterMs, 6);
  assert.equal(lost.lossPercent, 100);
});

test('uses a successful ping exit code when the output code page is unknown', () => {
  const result = createPingResult(null, Buffer.from('unrecognized ping output'), 3, 'win32');

  assert.equal(result.reachable, true);
  assert.equal(result.ms, null);
  assert.equal(result.replies, null);
  assert.equal(result.attempts, 3);
});

test('does not treat a failed ping process as a reply', () => {
  const error = Object.assign(new Error('ping exited with status 1'), { code: 1 });
  const result = createPingResult(error, Buffer.from('Request timed out.\r\n'), 1, 'win32');

  assert.equal(result.reachable, false);
  assert.equal(result.errorCode, 'NO_REPLY');
  assert.equal(result.error, 'Нет ICMP-ответа');
});
