'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyNetworkInterface,
  detectRadioTechnology,
  getActiveNetworkInterface,
  normalizeWindowsNetworkInterface,
} = require('../lib/network-interface');

test('network-interface classification distinguishes local Wi-Fi, Ethernet, and cellular adapters', () => {
  assert.equal(classifyNetworkInterface({ name: 'Wi-Fi', physicalMediaType: 'Native 802.11' }), 'wifi');
  assert.equal(classifyNetworkInterface({ name: 'Ethernet 2', mediaType: '802.3' }), 'ethernet');
  assert.equal(classifyNetworkInterface({ name: 'Mobile Broadband', physicalMediaType: 'WWAN' }), 'cellular');
  assert.equal(classifyNetworkInterface({ description: 'Yota LTE modem' }), 'cellular');
  assert.equal(classifyNetworkInterface({ description: 'Remote NDIS based Internet Sharing Device' }), 'cellular');
  assert.equal(classifyNetworkInterface({ name: 'Virtual adapter' }), 'other');
  assert.equal(detectRadioTechnology({ description: 'Yota 4G LTE USB modem' }), '4G / LTE');
  assert.equal(detectRadioTechnology({ description: '5G WWAN adapter' }), '5G');
  assert.equal(detectRadioTechnology({ description: 'Intel Ethernet adapter' }), null);
});

test('Windows network-interface metadata is bounded and normalized before display', () => {
  assert.deepEqual(normalizeWindowsNetworkInterface({
    name: ' Wi-Fi\n',
    description: 'Intel Wireless Adapter',
    mediaType: '802.3',
    physicalMediaType: 'Native 802.11',
    linkSpeed: ' 866.7 Mbps ',
  }), {
    kind: 'wifi',
    name: 'Wi-Fi',
    description: 'Intel Wireless Adapter',
    linkSpeed: '866.7 Mbps',
    radioTechnology: null,
  });
  assert.equal(normalizeWindowsNetworkInterface({ name: 'WWAN', description: 'Yota 4G LTE modem' }).radioTechnology, '4G / LTE');
  assert.equal(normalizeWindowsNetworkInterface(null), null);
  assert.equal(normalizeWindowsNetworkInterface({}), null);
});

test('active network-interface lookup is Windows-only and parses adapter metadata safely', async () => {
  let observedExecutable = '';
  let observedScript = '';
  const adapter = await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: (executable, args, options, callback) => {
      observedExecutable = executable;
      observedScript = args.at(-1);
      assert.equal(options.windowsHide, true);
      callback(null, JSON.stringify({ name: 'Ethernet', description: 'USB Ethernet', mediaType: '802.3', linkSpeed: '1 Gbps' }));
    },
  });

  assert.equal(observedExecutable, 'powershell.exe');
  assert.match(observedScript, /Get-NetRoute/);
  assert.match(observedScript, /Get-NetAdapter/);
  assert.equal(adapter.kind, 'ethernet');
  assert.equal(adapter.name, 'Ethernet');
  assert.equal(adapter.linkSpeed, '1 Gbps');
  assert.equal(await getActiveNetworkInterface({ platform: 'linux' }), null);
});

test('active network-interface lookup tolerates command and JSON failures', async () => {
  assert.equal(await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: (_executable, _args, _options, callback) => callback(Object.assign(new Error('not installed'), { code: 'ENOENT' })),
  }), null);
  assert.equal(await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: (_executable, _args, _options, callback) => callback(null, 'not json'),
  }), null);
});
