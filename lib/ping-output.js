'use strict';

const { TextDecoder } = require('node:util');
const { median, quantile } = require('./statistics');

const REPLY_LINE_PATTERN = /(?:\d+\s+bytes?\s+from\b|reply from\b|ответ от(?:\s|:))/i;
const REPLY_DETAILS_PATTERN = /(?:\bttl\s*=|\bbytes\s*=|число байт)/i;
const TIME_PATTERN = /(?:time|время)\s*([=<])?\s*([\d.,]+)\s*(?:ms|мс)/i;
const PACKET_TIMEOUT_PATTERN = /(?:request timed out|request timeout(?: for)?|timed out|no answer yet|destination (?:host|net|port) unreachable|network is unreachable|превышен интервал ожидания|истекло время ожидания|узел недоступен)/i;
const SEQUENCE_PATTERN = /(?:icmp_seq|seq)[=\s]+(\d+)/i;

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

    const lines = decoded.split(/\r?\n/);
    const replyLines = lines.filter((line) => REPLY_LINE_PATTERN.test(line) && REPLY_DETAILS_PATTERN.test(line));
    const samples = replyLines.map((line) => {
      const match = line.match(TIME_PATTERN);
      if (!match) return null;
      const raw = Number.parseFloat(match[2].replace(',', '.'));
      if (!Number.isFinite(raw)) return null;
      return { ms: match[1] === '<' ? raw / 2 : raw, lessThan: match[1] === '<', reported: raw };
    }).filter(Boolean);
    const packetSamples = [];
    let inferredSequence = 0;
    for (const line of lines) {
      const sequenceMatch = line.match(SEQUENCE_PATTERN);
      const sequence = sequenceMatch ? Number(sequenceMatch[1]) : inferredSequence;
      if (REPLY_LINE_PATTERN.test(line) && REPLY_DETAILS_PATTERN.test(line)) {
        const time = line.match(TIME_PATTERN);
        const raw = time ? Number.parseFloat(time[2].replace(',', '.')) : null;
        packetSamples.push({
          sequence,
          received: true,
          ms: Number.isFinite(raw) ? (time[1] === '<' ? raw / 2 : raw) : null,
        });
        inferredSequence = Math.max(inferredSequence + 1, sequence + 1);
      } else if (PACKET_TIMEOUT_PATTERN.test(line)) {
        packetSamples.push({ sequence, received: false, ms: null });
        inferredSequence = Math.max(inferredSequence + 1, sequence + 1);
      }
    }

    if (!replyLines.length && !packetSamples.length) continue;
    return { replyLines, samples, packetSamples };
  }

  return { replyLines: [], samples: [], packetSamples: [] };
}

function createPingResult(error, output, attempts, platform = process.platform) {
  const { replyLines, samples, packetSamples } = parsePingOutput(output, platform);
  if (replyLines.length) {
    const values = samples.map((sample) => sample.ms);
    const medianMs = median(values);
    const meanJitterMs = values.length > 1
      ? values.slice(1).reduce((total, value, index) => total + Math.abs(value - values[index]), 0) / (values.length - 1)
      : null;
    return {
      tested: true,
      reachable: true,
      ms: medianMs,
      p50Ms: medianMs,
      p95Ms: quantile(values, 0.95),
      minMs: values.length ? Math.min(...values) : null,
      maxMs: values.length ? Math.max(...values) : null,
      replies: replyLines.length,
      attempts,
      samplesMs: values,
      packetSamples,
      jitterMs: values.length > 1 ? Math.max(...values) - Math.min(...values) : null,
      meanJitterMs,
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
      p50Ms: null,
      p95Ms: null,
      minMs: null,
      maxMs: null,
      replies: null,
      attempts,
      samplesMs: [],
      packetSamples,
      jitterMs: null,
      meanJitterMs: null,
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
    p50Ms: null,
    p95Ms: null,
    minMs: null,
    maxMs: null,
    replies: 0,
    attempts,
    samplesMs: [],
    packetSamples: packetSamples.length ? packetSamples : Array.from({ length: attempts }, (_, sequence) => ({ sequence, received: false, ms: null })),
    jitterMs: null,
    meanJitterMs: null,
    lossPercent: error.code === 1 ? 100 : null,
    display: null,
    errorCode: error.code === 'ENOENT'
      ? 'PING_NOT_FOUND'
      : (error.code === 1 ? 'NO_REPLY' : (error.code || 'PING_FAILED')),
    error: error.code === 'ENOENT' ? 'Утилита ping не найдена' : 'Нет ICMP-ответа',
  };
}

module.exports = { createPingResult, parsePingOutput };
