'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
const serverSource = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');

function readProviderCatalog() {
  const match = appSource.match(/const PROVIDERS = (\[[\s\S]*?\]);\s*\n\s*const TRANSLATIONS =/);
  assert.ok(match, 'The browser provider catalog should be a self-contained array.');
  return vm.runInNewContext(match[1]);
}

function readSecureDnsCatalog() {
  const match = serverSource.match(/const SECURE_DNS_PROVIDERS = Object\.freeze\((\{[\s\S]*?\})\);/);
  assert.ok(match, 'The server should declare its supported secure DNS providers.');
  return vm.runInNewContext(`(${match[1]})`);
}

test('COMSS resolver catalog includes every previously missing provider without duplicate addresses', () => {
  const providers = readProviderCatalog();
  const ids = new Set();
  const addresses = new Map();
  const familyAddressCount = providers.reduce((total, provider) => total + provider.addresses.length + (provider.addressesV6 || []).length, 0);
  const expectedAddresses = new Map([
    ['comss-one', ['dns.comss.one']],
    ['gcore', ['95.85.95.85', '2.56.220.2']],
    ['controld', ['76.76.2.0', '76.76.10.0']],
    ['controld-family', ['76.76.2.4', '76.76.10.4']],
    ['alternate-dns', ['44.222.89.164', '76.223.122.150']],
    ['neustar', ['64.6.64.6', '64.6.65.6']],
    ['neustar-threat', ['156.154.70.2', '156.154.71.2']],
    ['neustar-family', ['156.154.70.3', '156.154.71.3']],
    ['dnswatch', ['84.200.69.80', '84.200.70.40']],
    ['safesurfer', ['104.197.28.121', '104.155.237.225']],
    ['freenom', ['80.80.80.80', '80.80.81.81']],
    ['rostelecom', ['46.61.250.140', '46.61.250.141']],
  ]);

  assert.ok(providers.length >= 32, 'The expanded catalog should include the COMSS providers and filtering profiles.');
  for (const provider of providers) {
    assert.ok(provider.id && !ids.has(provider.id), `Provider id must be unique: ${provider.id}`);
    ids.add(provider.id);
    assert.ok(provider.name && (provider.nameRu || provider.name) && (provider.nameEn || provider.name), `Provider ${provider.id} must have a name in both languages.`);
    assert.ok(Array.isArray(provider.addresses) && provider.addresses.length > 0, `Provider ${provider.id} must have a DNS target.`);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', `${provider.icon}.svg`)), `Provider icon is missing: ${provider.icon}`);

    for (const address of [...provider.addresses, ...(provider.addressesV6 || [])]) {
      assert.equal(typeof address, 'string', `Provider ${provider.id} has a non-string address.`);
      assert.ok(net.isIP(address) || /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(address), `Invalid DNS target for ${provider.id}: ${address}`);
    }
    for (const address of provider.addresses) {
      const key = address.toLowerCase();
      assert.ok(!addresses.has(key), `DNS target ${address} is assigned to both ${addresses.get(key)} and ${provider.id}.`);
      addresses.set(key, provider.id);
    }
  }

  for (const [id, expected] of expectedAddresses) {
    const provider = providers.find((item) => item.id === id);
    assert.ok(provider, `Missing DNS provider: ${id}`);
    assert.equal(Array.from(provider.addresses).join('|'), expected.join('|'), `Unexpected resolver addresses for ${id}`);
  }
  const rostelecom = providers.find((item) => item.id === 'rostelecom');
  assert.equal(rostelecom.nameRu, 'Ростелеком');
  assert.equal(rostelecom.nameEn, 'Rostelecom');
  const providerIcons = new Map([
    ['comss-one', 'comss'],
    ['controld', 'controld'],
    ['controld-uncensored', 'controld'],
    ['alternate-dns', 'alternate-dns'],
    ['neustar', 'neustar'],
    ['dnswatch', 'dnswatch'],
    ['safesurfer', 'safesurfer'],
    ['freenom', 'freenom'],
  ]);
  for (const [id, icon] of providerIcons) {
    assert.equal(providers.find((provider) => provider.id === id)?.icon, icon, `Provider ${id} should have a dedicated icon asset.`);
  }
  const neustar = providers.find((provider) => provider.id === 'neustar');
  assert.match(neustar.nameEn, /VeriSign/i, 'The former VeriSign resolver should be identified as the same Neustar endpoint.');
  assert.ok(addresses.size <= 96, 'The default provider catalog must fit within the main DNS-test API limit.');
  assert.ok(familyAddressCount > 64, 'The expanded IPv4/IPv6 catalog needs more than the old 64-target family-test cap.');
  assert.ok(familyAddressCount <= 128, 'The expanded catalog must fit within the IPv4/IPv6 API limit.');
});

test('standard OpenDNS secure endpoints match Cisco documentation', () => {
  const provider = readProviderCatalog().find((item) => item.id === 'opendns');
  assert.ok(provider, 'The standard OpenDNS profile must remain in the browser catalog.');
  assert.deepEqual(Array.from(provider.addresses), ['208.67.222.222', '208.67.220.220']);
  assert.deepEqual(Array.from(provider.addressesV6), ['2620:119:35::35', '2620:119:53::53']);
  assert.equal(provider.dohUrl, 'https://dns.opendns.com/dns-query');
  assert.equal(provider.dotHostname, 'dns.opendns.com');
});

test('Control D uncensored profile includes the tested DNS-filtering bypass endpoints', () => {
  const provider = readProviderCatalog().find((item) => item.id === 'controld-uncensored');
  const secureProvider = readSecureDnsCatalog()['controld-uncensored'];
  assert.ok(provider, 'The Control D uncensored profile must be available in the provider list.');
  assert.equal(provider.icon, 'controld');
  assert.match(provider.nameRu, /обход DNS-блокировок/i);
  assert.deepEqual(Array.from(provider.addresses), ['76.76.2.5', '76.76.10.5']);
  assert.equal(provider.dohUrl, 'https://freedns.controld.com/uncensored');
  assert.equal(provider.dotHostname, 'uncensored.freedns.controld.com');
  assert.equal(secureProvider.dohUrl, provider.dohUrl);
  assert.equal(secureProvider.dotHostname, provider.dotHostname);
});

test('browser and server agree on DoH and DoT endpoints for supported providers', () => {
  const providers = readProviderCatalog();
  const secureProviders = readSecureDnsCatalog();
  for (const provider of providers.filter((item) => item.dohUrl || item.dotHostname)) {
    const secure = secureProviders[provider.id];
    assert.ok(secure, `Secure DNS provider is missing from the server: ${provider.id}`);
    assert.equal(secure.dohUrl, provider.dohUrl || null, `DoH endpoint differs for ${provider.id}`);
    assert.equal(secure.dotHostname, provider.dotHostname || null, `DoT hostname differs for ${provider.id}`);
  }
});
