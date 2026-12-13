'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isLocalDeviceAddress, isPublicIpv4, maskLocalSystemDnsServers } = require('../lib/network-profile');

test('hides loopback and this device interface addresses without masking the router', () => {
  const configured = [
    '127.0.0.1',
    '::1',
    '192.168.1.1',
    '10.0.0.25',
    'fe80::1%eth0',
    '::ffff:192.168.1.20',
  ];
  const interfaces = ['192.168.1.20', 'fe80::1%eth0'];

  assert.deepEqual(maskLocalSystemDnsServers(configured, interfaces), [
    { address: null, local: true },
    { address: null, local: true },
    { address: '192.168.1.1', local: false },
    { address: '10.0.0.25', local: false },
    { address: null, local: true },
    { address: null, local: true },
  ]);
});

test('recognizes mapped IPv4 and scoped IPv6 local addresses', () => {
  assert.equal(isLocalDeviceAddress('::ffff:192.168.1.20', ['192.168.1.20']), true);
  assert.equal(isLocalDeviceAddress('fe80::1%12', ['fe80::1%eth0']), true);
  assert.equal(isLocalDeviceAddress('192.168.1.1', ['192.168.1.20']), false);
});

test('accepts public IPv4 resolver addresses and rejects private or reserved ranges', () => {
  assert.equal(isPublicIpv4('8.8.8.8'), true);
  assert.equal(isPublicIpv4('1.1.1.1'), true);
  for (const address of ['10.0.0.1', '100.64.0.1', '172.16.0.1', '192.168.1.1', '198.18.0.1', '203.0.113.4', '224.0.0.1', '::1']) {
    assert.equal(isPublicIpv4(address), false, `${address} should not be treated as a public IPv4 resolver`);
  }
});
