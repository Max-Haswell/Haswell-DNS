'use strict';

const { TextDecoder } = require('node:util');
const { median } = require('./statistics');

const REPLY_LINE_PATTERN = /(?:\d+\s+bytes?\s+from\b|reply from\b|ответ от(?:\s|:))/i;
const REPLY_DETAILS_PATTERN = /(?:\bttl\s*=|\bbytes\s*=|число байт)/i;
const TIME_PATTERN = /(?:time|время)\s*([=<])?\s*([\d.,]+)\s*(?:ms|мс)/i;

function parsePingOutput(output, platform = process.platform) {
  const buffer = Buffer.isBuffer(output) ? output : Buffer.from(output || '');
  const encodings = platform === 'win32'
    ? ['utf-8', 'ibm866', 'windows-1251']
    : ['utf-8'];

  for (const encoding of encodings) {
    let decoded;
    try {
      decoded = new TextDecoder(encoding).decode(buffer);
    } catch {
      continue;
    }

    const replyLines = decoded.split(/\r?\n/).filter((line) =>
      REPLY_LINE_PATTERN.test(line) && REPLY_DETAILS_PATTERN.test(line)
    );
    if (!replyLines.length) continue;

    const samples = replyLines.map((line) => {
      const match = line.match(TIME_PATTERN);
      if (!match) return null;
      const raw = Number.parseFloat(match[2].replace(',', '.'));
      if (!Number.isFinite(raw)) return null;
      return { ms: match[1] === '<' ? raw / 2 : raw, lessThan: match[1] === '<', reported: raw };
    }).filter(Boolean);

    return { replyLines, samples };
  }

  return { replyLines: [], samples: [] };
}

function createPingResult(error, output, attempts, platform = process.platform) {
  const { replyLines, samples } = parsePingOutput(output, platform);
  if (replyLines.length) {
    const values = samples.map((sample) => sample.ms);
    const medianMs = median(values);
    return {
      tested: true,
      reachable: true,
      ms: medianMs,
      minMs: values.length ? Math.min(...values) : null,
      maxMs: values.length ? Math.max(...values) : null,
      replies: replyLines.length,
      attempts,
      samplesMs: values,
      jitterMs: values.length > 1 ? Math.max(...values) - Math.min(...values) : null,
      lossPercent: attempts > 0 ? Math.max(0, ((attempts - replyLines.length) / attempts) * 100) : null,
      display: attempts === 1 && samples[0]?.lessThan ? `<${samples[0].reported} ms` : null,
      errorCode: null,
      error: null,
    };
  }

  // A successful ping process exit is definitive even if its localized output
  // uses an unrecognized Windows code page and cannot be parsed for RTT values.
  if (!error || error.code === 0) {
    return {
      tested: true,
      reachable: true,
      ms: null,
      minMs: null,
      maxMs: null,
      replies: null,
      attempts,
      samplesMs: [],
      jitterMs: null,
      lossPercent: null,
      display: null,
      errorCode: null,
      error: null,
    };
  }

  return {
    tested: true,
    reachable: false,
    ms: null,
    minMs: null,
    maxMs: null,
    replies: 0,
    attempts,
    samplesMs: [],
    jitterMs: null,
    lossPercent: error.code === 1 ? 100 : null,
    display: null,
    errorCode: error.code === 'ENOENT'
      ? 'PING_NOT_FOUND'
      : (error.code === 1 ? 'NO_REPLY' : (error.code || 'PING_FAILED')),
    error: error.code === 'ENOENT' ? 'Утилита ping не найдена' : 'Нет ICMP-ответа',
  };
}

module.exports = { createPingResult, parsePingOutput };
