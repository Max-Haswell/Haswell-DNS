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

test('saved and imported profiles retain the expanded DNS server list', () => {
  const normalizeProfile = loadNormalizeProfile();
  const servers = Array.from({ length: 63 }, (_, index) => ({ name: `Provider ${index + 1}`, address: `192.0.2.${index + 1}` }));
  const profile = normalizeProfile({ id: 'catalog-profile', name: 'All DNS', servers });

  assert.equal(profile.servers.length, 63);
  assert.equal(profile.servers[62].address, '192.0.2.63');
});

test('profile imports still enforce the shared 96-server cap', () => {
  const normalizeProfile = loadNormalizeProfile();
  const servers = Array.from({ length: 128 }, (_, index) => ({ name: `Provider ${index + 1}`, address: `192.0.2.${(index % 250) + 1}` }));
  const profile = normalizeProfile({ id: 'oversized-profile', name: 'Oversized', servers });

  assert.equal(profile.servers.length, 96);
});
