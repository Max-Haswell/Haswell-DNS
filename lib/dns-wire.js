'use strict';

const { randomInt } = require('node:crypto');
const { domainToASCII } = require('node:url');

const DNS_RECORD_TYPES = Object.freeze({
  A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28,
  SRV: 33, NAPTR: 35, DS: 43, RRSIG: 46, NSEC: 47, DNSKEY: 48, NSEC3: 50,
  TLSA: 52, SVCB: 64, HTTPS: 65, AXFR: 252, ANY: 255, CAA: 257,
});
const DNS_TYPE_NAMES = Object.freeze(Object.fromEntries(Object.entries(DNS_RECORD_TYPES).map(([name, type]) => [type, name])));
const RCODE_NAMES = Object.freeze({
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
  6: 'YXDOMAIN',
  7: 'YXRRSET',
  8: 'NXRRSET',
  9: 'NOTAUTH',
  10: 'NOTZONE',
});

function normalizeQuestionName(value) {
  const raw = String(value || '').trim().replace(/\.$/, '');
  if (!raw) throw new Error('Invalid DNS query name.');
  if (raw === '.') return { ascii: '', labels: [] };
  const ascii = domainToASCII(raw);
  if (!ascii || ascii.length > 253) throw new Error('Invalid DNS query name.');
  const labels = ascii.split('.');
  const labelBuffers = labels.map((label) => {
    const bytes = Buffer.from(label, 'ascii');
    if (bytes.length === 0 || bytes.length > 63) throw new Error('Invalid DNS query name.');
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  });
  return { ascii, labels: labelBuffers };
}

function normalizeType(recordType) {
  if (Number.isInteger(recordType) && recordType >= 0 && recordType <= 0xffff) return recordType;
  return DNS_RECORD_TYPES[String(recordType || '').toUpperCase()] || null;
}

function parseClientSubnet(value) {
  if (typeof value !== 'string' || !value.includes('/')) throw new Error('Invalid EDNS Client Subnet.');
  const [address, prefixText] = value.split('/', 2);
  const family = address.includes(':') ? 6 : 4;
  const prefix = Number(prefixText);
  const maxPrefix = family === 4 ? 32 : 128;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) throw new Error('Invalid EDNS Client Subnet.');
  const bytes = family === 4
    ? address.split('.').map(Number)
    : expandIpv6(address);
  if (family === 4 && (bytes.length !== 4 || bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255))) {
    throw new Error('Invalid EDNS Client Subnet.');
  }
  const addressBytes = family === 4 ? Buffer.from(bytes) : Buffer.from(bytes.flatMap((group) => [group >> 8, group & 0xff]));
  const significantBytes = Math.ceil(prefix / 8);
  const result = Buffer.from(addressBytes.subarray(0, significantBytes));
  if (prefix % 8 && result.length) result[result.length - 1] &= 0xff << (8 - (prefix % 8));
  return { family, prefix, bytes: result };
}

function makeDnsQuery(domain, recordType, options = {}) {
  const { ascii, labels } = normalizeQuestionName(domain);
  const type = normalizeType(recordType);
  if (type === null) throw new Error('Unsupported DNS record type.');
  const id = Number.isInteger(options.id) ? options.id & 0xffff : randomInt(0, 0x10000);
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(options.recursionDesired === false ? 0 : 0x0100, 2);
  header.writeUInt16BE(1, 4);
  const includeOpt = Boolean(options.dnssec || options.clientSubnet);
  header.writeUInt16BE(includeOpt ? 1 : 0, 10);
  const questionName = Buffer.concat([...labels, Buffer.from([0])]);
  const question = Buffer.alloc(4);
  question.writeUInt16BE(type, 0);
  question.writeUInt16BE(1, 2);
  const parts = [header, questionName, question];
  if (includeOpt) {
    const optionParts = [];
    if (options.clientSubnet) {
      const subnet = parseClientSubnet(options.clientSubnet);
      const option = Buffer.alloc(4 + subnet.bytes.length);
      option.writeUInt16BE(8, 0); // EDNS Client Subnet.
      option.writeUInt16BE(4 + subnet.bytes.length, 2);
      option.writeUInt16BE(subnet.family === 4 ? 1 : 2, 4);
      option.writeUInt8(subnet.prefix, 6);
      option.writeUInt8(0, 7); // Scope prefix length is set by the resolver.
      subnet.bytes.copy(option, 8);
      optionParts.push(option);
    }
    const optionData = Buffer.concat(optionParts);
    const opt = Buffer.alloc(11);
    opt.writeUInt16BE(41, 1);
    opt.writeUInt16BE(1232, 3);
    opt.writeUInt32BE(options.dnssec ? 0x00008000 : 0, 5);
    opt.writeUInt16BE(optionData.length, 9);
    parts.push(opt, optionData);
  }
  return { id, name: ascii, type, packet: Buffer.concat(parts) };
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
    if (labelLength === 0) return { name: labels.join('.'), nextOffset: nextOffset ?? cursor };
    if (cursor + labelLength > message.length) return null;
    length += labelLength + (labels.length ? 1 : 0);
    if (length > 253) return null;
    labels.push(message.toString('ascii', cursor, cursor + labelLength));
    cursor += labelLength;
  }
  return null;
}

function expandIpv6(value) {
  const raw = String(value || '').split('%')[0].toLowerCase();
  if (!raw.includes(':')) return [];
  const double = raw.split('::');
  if (double.length > 2) return [];
  const left = double[0] ? double[0].split(':') : [];
  const right = double.length === 2 && double[1] ? double[1].split(':') : [];
  const fillCount = double.length === 2 ? 8 - left.length - right.length : 0;
  if ((double.length === 1 && left.length !== 8) || fillCount < 0) return [];
  const groups = [...left, ...Array(fillCount).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return [];
  return groups.map((group) => Number.parseInt(group, 16));
}

function formatIpv6Address(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== 16) return null;
  const groups = Array.from({ length: 8 }, (_, index) => bytes.readUInt16BE(index * 2).toString(16));
  let bestStart = -1;
  let bestLength = 1;
  for (let index = 0; index < groups.length;) {
    if (groups[index] !== '0') { index += 1; continue; }
    let end = index;
    while (end < groups.length && groups[end] === '0') end += 1;
    if (end - index > bestLength) { bestStart = index; bestLength = end - index; }
    index = end;
  }
  if (bestStart === -1) return groups.join(':');
  const left = groups.slice(0, bestStart).join(':');
  const right = groups.slice(bestStart + bestLength).join(':');
  return `${left}::${right}`;
}

function decodeTextRdata(data) {
  const chunks = [];
  for (let offset = 0; offset < data.length;) {
    const length = data[offset++];
    if (offset + length > data.length) return null;
    chunks.push(data.toString('utf8', offset, offset + length));
    offset += length;
  }
  return chunks;
}

function decodeRecordData(message, type, offset, length) {
  const end = offset + length;
  const data = message.subarray(offset, end);
  const readNameAt = (at) => {
    const parsed = readDnsName(message, at);
    return parsed && parsed.nextOffset <= end ? parsed : null;
  };
  if (type === DNS_RECORD_TYPES.A && length === 4) return [...data].join('.');
  if (type === DNS_RECORD_TYPES.AAAA && length === 16) return formatIpv6Address(data);
  if ([DNS_RECORD_TYPES.NS, DNS_RECORD_TYPES.CNAME, DNS_RECORD_TYPES.PTR, 39].includes(type)) return readNameAt(offset)?.name || null;
  if (type === DNS_RECORD_TYPES.MX && length >= 3) {
    const exchange = readNameAt(offset + 2);
    return exchange ? `${message.readUInt16BE(offset)} ${exchange.name}` : null;
  }
  if (type === DNS_RECORD_TYPES.SOA) {
    const mname = readNameAt(offset);
    if (!mname) return null;
    const rname = readNameAt(mname.nextOffset);
    if (!rname || rname.nextOffset + 20 > end) return null;
    const fields = Array.from({ length: 5 }, (_, index) => message.readUInt32BE(rname.nextOffset + index * 4));
    return `${mname.name} ${rname.name} ${fields.join(' ')}`;
  }
  if (type === DNS_RECORD_TYPES.TXT) return decodeTextRdata(data)?.join('') ?? null;
  if (type === DNS_RECORD_TYPES.SRV && length >= 7) {
    const target = readNameAt(offset + 6);
    return target ? `${message.readUInt16BE(offset)} ${message.readUInt16BE(offset + 2)} ${message.readUInt16BE(offset + 4)} ${target.name}` : null;
  }
  if (type === DNS_RECORD_TYPES.CAA && length >= 2) {
    const tagLength = data[1];
    if (2 + tagLength > data.length) return null;
    return `${data[0]} ${data.toString('ascii', 2, 2 + tagLength)} ${data.toString('utf8', 2 + tagLength)}`;
  }
  if (type === DNS_RECORD_TYPES.DS && length >= 4) {
    return `${message.readUInt16BE(offset)} ${data[2]} ${data[3]} ${data.subarray(4).toString('hex').toUpperCase()}`;
  }
  if (type === DNS_RECORD_TYPES.DNSKEY && length >= 4) {
    return `${message.readUInt16BE(offset)} ${data[2]} ${data[3]} ${data.subarray(4).toString('base64')}`;
  }
  if (type === DNS_RECORD_TYPES.RRSIG && length >= 19) {
    const signer = readNameAt(offset + 18);
    if (!signer) return null;
    return `${message.readUInt16BE(offset)} ${data[2]} ${data[3]} ${message.readUInt32BE(offset + 4)} ${message.readUInt32BE(offset + 8)} ${message.readUInt32BE(offset + 12)} ${message.readUInt16BE(offset + 16)} ${signer.name} ${message.subarray(signer.nextOffset, end).toString('base64')}`;
  }
  if (type === DNS_RECORD_TYPES.TLSA && length >= 3) return `${data[0]} ${data[1]} ${data[2]} ${data.subarray(3).toString('hex').toUpperCase()}`;
  if (type === DNS_RECORD_TYPES.NSEC) {
    const next = readNameAt(offset);
    return next ? `${next.name} ${message.subarray(next.nextOffset, end).toString('hex').toUpperCase()}` : null;
  }
  if (type === DNS_RECORD_TYPES.SVCB || type === DNS_RECORD_TYPES.HTTPS) {
    const target = readNameAt(offset + 2);
    return target ? `${message.readUInt16BE(offset)} ${target.name} ${message.subarray(target.nextOffset, end).toString('hex').toUpperCase()}` : null;
  }
  if (type === DNS_RECORD_TYPES.NAPTR && length >= 7) {
    let cursor = offset + 4;
    const strings = [];
    for (let index = 0; index < 3; index += 1) {
      const size = message[cursor++];
      if (cursor + size > end) return null;
      strings.push(message.toString('utf8', cursor, cursor + size));
      cursor += size;
    }
    const replacement = readNameAt(cursor);
    return replacement ? `${message.readUInt16BE(offset)} ${message.readUInt16BE(offset + 2)} ${strings.map((part) => JSON.stringify(part)).join(' ')} ${replacement.name}` : null;
  }
  return data.toString('hex').toUpperCase();
}

function parseSection(message, offset, count, section) {
  const records = [];
  let cursor = offset;
  for (let index = 0; index < count; index += 1) {
    const owner = readDnsName(message, cursor);
    if (!owner || owner.nextOffset + 10 > message.length) return null;
    cursor = owner.nextOffset;
    const type = message.readUInt16BE(cursor);
    const recordClass = message.readUInt16BE(cursor + 2);
    const ttl = message.readUInt32BE(cursor + 4);
    const length = message.readUInt16BE(cursor + 8);
    const dataOffset = cursor + 10;
    if (dataOffset + length > message.length) return null;
    const decoded = decodeRecordData(message, type, dataOffset, length);
    records.push({
      name: owner.name,
      type: DNS_TYPE_NAMES[type] || `TYPE${type}`,
      typeCode: type,
      class: recordClass,
      ttl,
      data: decoded,
      section,
    });
    cursor = dataOffset + length;
  }
  return { records, nextOffset: cursor };
}

function parseDnsMessage(message) {
  if (!Buffer.isBuffer(message) || message.length < 12) return null;
  const flags = message.readUInt16BE(2);
  const questionCount = message.readUInt16BE(4);
  const answerCount = message.readUInt16BE(6);
  const authorityCount = message.readUInt16BE(8);
  const additionalCount = message.readUInt16BE(10);
  let offset = 12;
  const questions = [];
  for (let index = 0; index < questionCount; index += 1) {
    const parsed = readDnsName(message, offset);
    if (!parsed || parsed.nextOffset + 4 > message.length) return null;
    const typeCode = message.readUInt16BE(parsed.nextOffset);
    questions.push({ name: parsed.name, type: DNS_TYPE_NAMES[typeCode] || `TYPE${typeCode}`, typeCode, class: message.readUInt16BE(parsed.nextOffset + 2) });
    offset = parsed.nextOffset + 4;
  }
  const answer = parseSection(message, offset, answerCount, 'answer');
  if (!answer) return null;
  const authority = parseSection(message, answer.nextOffset, authorityCount, 'authority');
  if (!authority) return null;
  const additional = parseSection(message, authority.nextOffset, additionalCount, 'additional');
  if (!additional) return null;
  const extendedRcode = additional.records.find((record) => record.typeCode === 41)?.ttl;
  const rcode = ((Number.isFinite(extendedRcode) ? (extendedRcode >>> 24) : 0) << 4) | (flags & 0x000f);
  return {
    id: message.readUInt16BE(0),
    flags,
    response: Boolean(flags & 0x8000),
    authoritative: Boolean(flags & 0x0400),
    truncated: Boolean(flags & 0x0200),
    recursionDesired: Boolean(flags & 0x0100),
    recursionAvailable: Boolean(flags & 0x0080),
    authenticatedData: Boolean(flags & 0x0020),
    checkingDisabled: Boolean(flags & 0x0010),
    rcode,
    rcodeName: RCODE_NAMES[rcode] || `RCODE ${rcode}`,
    questions,
    answer: answer.records,
    authority: authority.records,
    additional: additional.records,
  };
}

function responseQuestionMatches(message, expected) {
  const expectedName = String(expected?.domain || '').trim().replace(/\.$/, '').toLowerCase();
  const expectedType = normalizeType(expected?.recordType);
  if (!expectedName || expectedType === null || message.readUInt16BE(4) !== 1) return false;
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
  const parsed = parseDnsMessage(message);
  if (!parsed) {
    if (expectedQuestion || message.length !== 12) return null;
    const rcode = flags & 0x000f;
    const truncated = Boolean(flags & 0x0200);
    const answerCount = message.readUInt16BE(6);
    return {
      tested: true,
      responded: true,
      resolutionSucceeded: false,
      ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
      rcode,
      rcodeName: RCODE_NAMES[rcode] || `RCODE ${rcode}`,
      truncated,
      answerCount,
      answers: [],
      authority: [],
      additional: [],
      authoritative: Boolean(flags & 0x0400),
      authenticatedData: Boolean(flags & 0x0020),
      errorCode: rcode === 0 ? null : `RCODE_${rcode}`,
      error: rcode === 0 ? null : (RCODE_NAMES[rcode] || `RCODE ${rcode}`),
    };
  }
  const answers = parsed.answer.filter((record) => record.class === 1).map(({ name, type, ttl, data }) => ({ name, type, ttl, data }));
  return {
    tested: true,
    responded: true,
    ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
    rcode: parsed.rcode,
    rcodeName: parsed.rcodeName,
    truncated: parsed.truncated,
    answerCount: message.readUInt16BE(6),
    resolutionSucceeded: parsed.rcode === 0 && !parsed.truncated && message.readUInt16BE(6) > 0,
    answers,
    authority: parsed.authority.filter((record) => record.class === 1).map(({ name, type, ttl, data }) => ({ name, type, ttl, data })),
    additional: parsed.additional.filter((record) => record.class === 1).map(({ name, type, ttl, data }) => ({ name, type, ttl, data })),
    authoritative: parsed.authoritative,
    authenticatedData: parsed.authenticatedData,
    errorCode: parsed.rcode === 0 ? null : `RCODE_${parsed.rcode}`,
    error: parsed.rcode === 0 ? null : parsed.rcodeName,
  };
}

function frameDnsTcpQuery(packet) {
  if (!Buffer.isBuffer(packet) || packet.length > 0xffff) throw new Error('Invalid DNS TCP message.');
  const frame = Buffer.allocUnsafe(packet.length + 2);
  frame.writeUInt16BE(packet.length, 0);
  packet.copy(frame, 2);
  return frame;
}

module.exports = {
  DNS_RECORD_TYPES,
  frameDnsTcpQuery,
  makeDnsQuery,
  parseDnsMessage,
  parseDnsResponse,
};
