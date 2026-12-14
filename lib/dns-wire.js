'use strict';

const { randomInt } = require('node:crypto');
const { domainToASCII } = require('node:url');

const DNS_RECORD_TYPES = Object.freeze({ A: 1, AAAA: 28, CNAME: 5, MX: 15, NS: 2, TXT: 16 });
const DNS_TYPE_NAMES = Object.freeze(Object.fromEntries(Object.entries(DNS_RECORD_TYPES).map(([name, type]) => [type, name])));
const RCODE_NAMES = Object.freeze({
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
});

function makeDnsQuery(domain, recordType, { dnssec = false, id = randomInt(0, 0x10000) } = {}) {
  const ascii = domainToASCII(String(domain || '').trim().replace(/\.$/, ''));
  const type = DNS_RECORD_TYPES[String(recordType || '').toUpperCase()];
  if (!ascii || !type || ascii.length > 253) throw new Error('Некорректное имя DNS-запроса.');

  const labels = ascii.split('.');
  const labelBuffers = labels.map((label) => {
    const bytes = Buffer.from(label, 'ascii');
    if (bytes.length === 0 || bytes.length > 63) throw new Error('Некорректное имя DNS-запроса.');
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  });
  const questionName = Buffer.concat([...labelBuffers, Buffer.from([0])]);
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x0100, 2); // Standard query with recursion desired.
  header.writeUInt16BE(1, 4); // One question.
  header.writeUInt16BE(dnssec ? 1 : 0, 10); // EDNS OPT record when checking DNSSEC.
  const question = Buffer.alloc(4);
  question.writeUInt16BE(type, 0);
  question.writeUInt16BE(1, 2); // IN class.

  const parts = [header, questionName, question];
  if (dnssec) {
    const opt = Buffer.alloc(11);
    opt.writeUInt16BE(41, 1); // OPT pseudo-record.
    opt.writeUInt16BE(1232, 3); // Advertised UDP payload size.
    opt.writeUInt32BE(0x00008000, 5); // EDNS DO (DNSSEC OK) flag.
    parts.push(opt);
  }
  return { id, packet: Buffer.concat(parts) };
}

function readDnsName(message, offset) {
  const labels = [];
  const visited = new Set();
  let cursor = offset;
  let nextOffset = null;
  let jumps = 0;
  let length = 0;

  while (cursor < message.length) {
    const labelLength = message[cursor];
    if ((labelLength & 0xc0) === 0xc0) {
      if (cursor + 1 >= message.length) return null;
      const pointer = ((labelLength & 0x3f) << 8) | message[cursor + 1];
      if (pointer >= message.length || visited.has(pointer) || jumps > message.length) return null;
      visited.add(pointer);
      if (nextOffset === null) nextOffset = cursor + 2;
      cursor = pointer;
      jumps += 1;
      continue;
    }
    if ((labelLength & 0xc0) !== 0 || labelLength > 63) return null;
    cursor += 1;
    if (labelLength === 0) {
      return { name: labels.join('.'), nextOffset: nextOffset ?? cursor };
    }
    if (cursor + labelLength > message.length) return null;
    length += labelLength + (labels.length ? 1 : 0);
    if (length > 253) return null;
    labels.push(message.toString('ascii', cursor, cursor + labelLength));
    cursor += labelLength;
  }
  return null;
}

function formatIpv6Address(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== 16) return null;
  const groups = Array.from({ length: 8 }, (_, index) => bytes.readUInt16BE(index * 2).toString(16));
  let bestStart = -1;
  let bestLength = 1;
  for (let index = 0; index < groups.length;) {
    if (groups[index] !== '0') {
      index += 1;
      continue;
    }
    let end = index;
    while (end < groups.length && groups[end] === '0') end += 1;
    if (end - index > bestLength) {
      bestStart = index;
      bestLength = end - index;
    }
    index = end;
  }
  if (bestStart === -1) return groups.join(':');
  const left = groups.slice(0, bestStart).join(':');
  const right = groups.slice(bestStart + bestLength).join(':');
  return `${left}::${right}`;
}

function parseAnswerRecords(message) {
  const questionCount = message.readUInt16BE(4);
  const answerCount = message.readUInt16BE(6);
  let offset = 12;
  for (let index = 0; index < questionCount; index += 1) {
    const questionName = readDnsName(message, offset);
    if (!questionName || questionName.nextOffset + 4 > message.length) return [];
    offset = questionName.nextOffset + 4;
  }

  const answers = [];
  for (let index = 0; index < answerCount; index += 1) {
    const owner = readDnsName(message, offset);
    if (!owner || owner.nextOffset + 10 > message.length) break;
    offset = owner.nextOffset;
    const type = message.readUInt16BE(offset);
    const recordClass = message.readUInt16BE(offset + 2);
    const ttl = message.readUInt32BE(offset + 4);
    const dataLength = message.readUInt16BE(offset + 8);
    const dataOffset = offset + 10;
    if (dataOffset + dataLength > message.length) break;
    offset = dataOffset + dataLength;

    if (recordClass !== 1) continue;
    let data = null;
    if (type === DNS_RECORD_TYPES.A && dataLength === 4) {
      data = [...message.subarray(dataOffset, dataOffset + 4)].join('.');
    } else if (type === DNS_RECORD_TYPES.AAAA && dataLength === 16) {
      data = formatIpv6Address(message.subarray(dataOffset, dataOffset + 16));
    }
    if (data !== null) {
      answers.push({ name: owner.name, type: DNS_TYPE_NAMES[type] || `TYPE${type}`, ttl, data });
    }
  }
  return answers;
}

function responseQuestionMatches(message, expected) {
  const expectedName = domainToASCII(String(expected?.domain || '').trim().replace(/\.$/, '')).toLowerCase();
  const expectedType = DNS_RECORD_TYPES[String(expected?.recordType || '').toUpperCase()];
  if (!expectedName || !expectedType || message.readUInt16BE(4) !== 1) return false;
  const question = readDnsName(message, 12);
  if (!question || question.nextOffset + 4 > message.length) return false;
  return question.name.toLowerCase() === expectedName
    && message.readUInt16BE(question.nextOffset) === expectedType
    && message.readUInt16BE(question.nextOffset + 2) === 1;
}

function parseDnsResponse(message, queryId, startedAt = process.hrtime.bigint(), expectedQuestion = null) {
  if (!Buffer.isBuffer(message) || message.length < 12 || message.readUInt16BE(0) !== queryId) return null;
  const flags = message.readUInt16BE(2);
  if ((flags & 0x8000) === 0) return null;
  if (expectedQuestion && !responseQuestionMatches(message, expectedQuestion)) {
    return {
      tested: true,
      responded: false,
      resolutionSucceeded: false,
      ms: null,
      rcode: null,
      rcodeName: null,
      truncated: false,
      answerCount: 0,
      answers: [],
      authenticatedData: false,
      errorCode: 'QUESTION_MISMATCH',
      error: 'DNS response question did not match the request.',
    };
  }
  const rcode = flags & 0x000f;
  const rcodeName = RCODE_NAMES[rcode] || `RCODE ${rcode}`;
  const answerCount = message.readUInt16BE(6);
  const truncated = Boolean(flags & 0x0200);
  let answers = [];
  try {
    answers = parseAnswerRecords(message);
  } catch {
    answers = [];
  }
  return {
    tested: true,
    responded: true,
    ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
    rcode,
    rcodeName,
    truncated,
    answerCount,
    resolutionSucceeded: rcode === 0 && !truncated && answerCount > 0,
    answers,
    authenticatedData: Boolean(flags & 0x0020),
    errorCode: rcode === 0 ? null : `RCODE_${rcode}`,
    error: rcode === 0 ? null : rcodeName,
  };
}

function frameDnsTcpQuery(packet) {
  if (!Buffer.isBuffer(packet) || packet.length > 0xffff) throw new Error('Invalid DNS TCP message.');
  const frame = Buffer.allocUnsafe(packet.length + 2);
  frame.writeUInt16BE(packet.length, 0);
  packet.copy(frame, 2);
  return frame;
}

module.exports = { DNS_RECORD_TYPES, makeDnsQuery, parseDnsResponse, frameDnsTcpQuery };
