'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ADVANCED_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'advanced.js'), 'utf8');

function loadNormalizeProfile() {
  const start = ADVANCED_SOURCE.indexOf('function normalizeProfile(profile) {');
  const end = ADVANCED_SOURCE.indexOf('\n  function makeId()', start);
  assert.notEqual(start, -1, 'Missing normalizeProfile in public/advanced.js');
  assert.notEqual(end, -1, 'Missing makeId after normalizeProfile in public/advanced.js');
  const context = vm.createContext({ PROFILE_SERVER_LIMIT: 96 });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  return context.normalizeProfile;
}

function loadSummarizeDnsRun() {
  const start = ADVANCED_SOURCE.indexOf('function summarizeDnsRun(detail) {');
  const end = ADVANCED_SOURCE.indexOf('\n  function recordDnsRun(detail)', start);
  assert.notEqual(start, -1, 'Missing summarizeDnsRun in public/advanced.js');
  assert.notEqual(end, -1, 'Missing recordDnsRun after summarizeDnsRun');
  const context = vm.createContext({
    Date,
    median: (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    percentile: (values) => values.length ? Math.max(...values) : null,
  });
  vm.runInContext(ADVANCED_SOURCE.slice(start, end), context, { filename: 'public/advanced.js' });
  return context.summarizeDnsRun;
}

test('saved and imported profiles retain the expanded DNS server list', () => {
  const normalizeProfile = loadNormalizeProfile();
  const servers = Array.from({ length: 63 }, (_, index) => ({ name: `Provider ${index + 1}`, address: `192.0.2.${index + 1}` }));
  const profile = normalizeProfile({ id: 'catalog-profile', name: 'All DNS', servers });

  assert.equal(profile.servers.length, 63);
  assert.equal(profile.servers[62].address, '192.0.2.63');
});

test('ping-only results do not reuse retained DNS values in run history', () => {
  const summarizeDnsRun = loadSummarizeDnsRun();
  const summary = summarizeDnsRun({
    checkedAt: '2026-12-13T00:00:00.000Z',
    settings: { mode: 'ping', recordType: 'A' },
    results: [{
      address: '1.1.1.1',
      dns: { tested: true, responded: true, ms: 12, rcode: 0, samplesMs: [11, 12, 13] },
      ping: { tested: true, reachable: true, ms: 7 },
    }],
  });

  assert.equal(summary.dnsTested, 0);
  assert.equal(summary.dnsResponded, 0);
  assert.equal(summary.dnsP50, null);
  assert.equal(summary.pingTested, 1);
  assert.equal(summary.mode, 'ping');
});

test('DNS-only runs do not reuse retained ICMP values as fresh measurements', () => {
  const summarizeDnsRun = loadSummarizeDnsRun();
  const summary = summarizeDnsRun({
    settings: { mode: 'dns', recordType: 'A' },
    results: [{
      dns: { tested: true, responded: true, ms: 12, rcode: 0 },
      ping: { tested: true, reachable: true, ms: 7 },
    }],
  });

  assert.equal(summary.dnsTested, 1);
  assert.equal(summary.pingTested, 0);
  assert.equal(summary.pingPercent, null);
});

test('profile imports still enforce the shared 96-server cap', () => {
  const normalizeProfile = loadNormalizeProfile();
  const servers = Array.from({ length: 128 }, (_, index) => ({ name: `Provider ${index + 1}`, address: `192.0.2.${(index % 250) + 1}` }));
  const profile = normalizeProfile({ id: 'oversized-profile', name: 'Oversized', servers });

  assert.equal(profile.servers.length, 96);
});
