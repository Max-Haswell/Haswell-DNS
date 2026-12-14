'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { DNS_RECORD_TYPES, frameDnsTcpQuery, makeDnsQuery, parseDnsResponse } = require('../lib/dns-wire');

test('encodes DNS questions with the requested record type and transaction id', () => {
  const query = makeDnsQuery('example.com', 'AAAA', { id: 0x1234 });
  assert.equal(query.id, 0x1234);
  assert.equal(query.packet.readUInt16BE(0), 0x1234);
  assert.equal(query.packet.readUInt16BE(4), 1);
  assert.equal(query.packet.readUInt16BE(query.packet.length - 4), DNS_RECORD_TYPES.AAAA);
  assert.equal(query.packet.readUInt16BE(10), 0);
});

test('adds an EDNS DNSSEC OK bit only to DNSSEC-aware queries', () => {
  const query = makeDnsQuery('example.com', 'A', { id: 1, dnssec: true });
  assert.equal(query.packet.readUInt16BE(10), 1);
  assert.equal(query.packet.readUInt16BE(query.packet.length - 10), 41);
  assert.equal(query.packet.readUInt32BE(query.packet.length - 6), 0x00008000);
  assert.equal(query.packet.readUInt16BE(query.packet.length - 2), 0);
});

test('parses DNSSEC authentication, RCODE and answer count from a matching response', () => {
  const query = makeDnsQuery('example.com', 'A', { id: 0xbeef });
  const response = Buffer.from(query.packet.subarray(0, 12));
  response.writeUInt16BE(0x81a0, 2); // Response, recursion available, authenticated data.
  response.writeUInt16BE(1, 6);
  const parsed = parseDnsResponse(response, query.id, process.hrtime.bigint());

  assert.equal(parsed.responded, true);
  assert.equal(parsed.rcode, 0);
  assert.equal(parsed.answerCount, 1);
  assert.equal(parsed.authenticatedData, true);
  assert.equal(parseDnsResponse(response, 0x1234), null);
});

test('distinguishes an NXDOMAIN server reply from successful name resolution', () => {
  const query = makeDnsQuery('missing.example', 'A', { id: 0x9876 });
  const response = Buffer.from(query.packet);
  response.writeUInt16BE(0x8183, 2); // DNS response, recursion available, NXDOMAIN.
  response.writeUInt16BE(0, 6);

  const parsed = parseDnsResponse(response, query.id, process.hrtime.bigint(), { domain: 'missing.example', recordType: 'A' });
  assert.equal(parsed.responded, true);
  assert.equal(parsed.rcodeName, 'NXDOMAIN');
  assert.equal(parsed.errorCode, 'RCODE_3');
  assert.equal(parsed.resolutionSucceeded, false);
});

test('does not count NOERROR with no requested records as successful resolution', () => {
  const query = makeDnsQuery('empty.example', 'AAAA', { id: 0x6798 });
  const response = Buffer.from(query.packet);
  response.writeUInt16BE(0x8180, 2);
  response.writeUInt16BE(0, 6);

  const parsed = parseDnsResponse(response, query.id, process.hrtime.bigint(), { domain: 'empty.example', recordType: 'AAAA' });
  assert.equal(parsed.responded, true);
  assert.equal(parsed.rcode, 0);
  assert.equal(parsed.answerCount, 0);
  assert.equal(parsed.resolutionSucceeded, false);
});

test('rejects a DNS response whose echoed question differs from the query', () => {
  const query = makeDnsQuery('expected.example', 'A', { id: 0x1111 });
  const unexpectedQuestion = makeDnsQuery('other.example', 'A', { id: query.id });
  const response = Buffer.from(unexpectedQuestion.packet);
  response.writeUInt16BE(0x8180, 2);

  const parsed = parseDnsResponse(response, query.id, process.hrtime.bigint(), { domain: 'expected.example', recordType: 'A' });
  assert.equal(parsed.responded, false);
  assert.equal(parsed.errorCode, 'QUESTION_MISMATCH');
  assert.equal(parsed.resolutionSucceeded, false);
});

test('detects a truncated UDP DNS response so the caller can retry over TCP', () => {
  const query = makeDnsQuery('example.com', 'A', { id: 0x55aa });
  const response = Buffer.from(query.packet.subarray(0, 12));
  response.writeUInt16BE(0x8380, 2); // QR, TC, recursion available, NOERROR.

  const parsed = parseDnsResponse(response, query.id);
  assert.equal(parsed.responded, true);
  assert.equal(parsed.truncated, true);
});

test('parses compressed A answers for the IPv4 and IPv6 comparison feature', () => {
  const query = makeDnsQuery('example.com', 'A', { id: 0x2468 });
  const question = query.packet.subarray(12);
  const answerHeader = Buffer.alloc(12);
  answerHeader.writeUInt16BE(query.id, 0);
  answerHeader.writeUInt16BE(0x8180, 2);
  answerHeader.writeUInt16BE(1, 4);
  answerHeader.writeUInt16BE(1, 6);
  const aRecord = Buffer.from([
    0xc0, 0x0c, // name pointer to the question
    0x00, 0x01, 0x00, 0x01, // A, IN
    0x00, 0x00, 0x01, 0x2c, // TTL 300
    0x00, 0x04, 93, 184, 216, 34,
  ]);
  const response = Buffer.concat([answerHeader, question, aRecord]);

  const parsed = parseDnsResponse(response, query.id);
  assert.deepEqual(parsed.answers, [{ name: 'example.com', type: 'A', ttl: 300, data: '93.184.216.34' }]);
});

test('parses and compresses an IPv6 AAAA answer', () => {
  const query = makeDnsQuery('example.com', 'AAAA', { id: 0x1357 });
  const question = query.packet.subarray(12);
  const answerHeader = Buffer.alloc(12);
  answerHeader.writeUInt16BE(query.id, 0);
  answerHeader.writeUInt16BE(0x8180, 2);
  answerHeader.writeUInt16BE(1, 4);
  answerHeader.writeUInt16BE(1, 6);
  const address = Buffer.from('26064700470000000000000000001111', 'hex');
  const aaaaRecord = Buffer.concat([
    Buffer.from([0xc0, 0x0c, 0x00, 0x1c, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3c, 0x00, 0x10]),
    address,
  ]);
  const response = Buffer.concat([answerHeader, question, aaaaRecord]);

  const parsed = parseDnsResponse(response, query.id);
  assert.deepEqual(parsed.answers, [{ name: 'example.com', type: 'AAAA', ttl: 60, data: '2606:4700:4700::1111' }]);
});

test('frames TCP DNS messages with the RFC 1035 two-byte length prefix', () => {
  const packet = Buffer.from([0x12, 0x34, 0x56]);
  const framed = frameDnsTcpQuery(packet);
  assert.equal(framed.readUInt16BE(0), packet.length);
  assert.deepEqual(framed.subarray(2), packet);
});
