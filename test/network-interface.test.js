'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyNetworkInterface,
  detectRadioTechnology,
  getActiveNetworkInterface,
  normalizeNetworkRoute,
  normalizeWindowsNetworkInterface,
  parseIwdLink,
  parseMacHardwarePorts,
  parseMacRoute,
  parseMacWirelessMetadata,
  parseWindowsWirelessMetadata,
} = require('../lib/network-interface');

function commandFixture(fixtures, seen = []) {
  return (executable, args, options, callback) => {
    seen.push({ executable, args, options });
    const key = `${executable} ${args.join(' ')}`;
    const result = Object.entries(fixtures).find(([pattern]) => key.includes(pattern));
    if (!result) {
      callback(Object.assign(new Error(`not installed: ${key}`), { code: 'ENOENT' }));
      return;
    }
    callback(null, result[1]);
  };
}

test('network-interface classification distinguishes physical, cellular, VPN, tunnel, and virtual adapters', () => {
  assert.equal(classifyNetworkInterface({ name: 'Wi-Fi', physicalMediaType: 'Native 802.11' }), 'wifi');
  assert.equal(classifyNetworkInterface({ name: 'Ethernet 2', mediaType: '802.3' }), 'ethernet');
  assert.equal(classifyNetworkInterface({ name: 'eth0', type: 'ether' }), 'ethernet');
  assert.equal(classifyNetworkInterface({ name: 'enp0s31f6', type: 'ether' }), 'ethernet');
  assert.equal(classifyNetworkInterface({ name: 'utun4' }), 'tunnel');
  assert.equal(classifyNetworkInterface({ name: 'Mobile Broadband', physicalMediaType: 'WWAN' }), 'cellular');
  assert.equal(classifyNetworkInterface({ description: 'Yota LTE modem' }), 'cellular');
  assert.equal(classifyNetworkInterface({ description: 'Remote NDIS based Internet Sharing Device' }), 'cellular');
  assert.equal(classifyNetworkInterface({ name: 'WireGuard Tunnel' }), 'vpn');
  assert.equal(classifyNetworkInterface({ name: 'tun0' }), 'tunnel');
  assert.equal(classifyNetworkInterface({ name: 'vEthernet (Default Switch)', description: 'Hyper-V Virtual Ethernet Adapter' }), 'virtual-switch');
  assert.equal(classifyNetworkInterface({ name: 'Virtual adapter' }), 'virtual');
  assert.equal(detectRadioTechnology({ description: 'Yota 4G LTE USB modem' }), '4G / LTE');
  assert.equal(detectRadioTechnology({ description: '5G WWAN adapter' }), '5G');
  assert.equal(detectRadioTechnology({ description: 'Intel Ethernet adapter' }), null);
});

test('Windows adapter metadata is bounded, normalized, and includes radio fields when available', () => {
  assert.deepEqual(normalizeWindowsNetworkInterface({
    name: ' Wi-Fi\n',
    description: 'Intel Wireless Adapter',
    mediaType: '802.3',
    physicalMediaType: 'Native 802.11',
    linkSpeed: ' 866.7 Mbps ',
    wifiStandard: '802.11ax',
    signalPercent: '87%',
    channel: '44',
  }), {
    kind: 'wifi',
    name: 'Wi-Fi',
    description: 'Intel Wireless Adapter',
    status: null,
    interfaceIndex: null,
    linkSpeed: '866.7 Mbps',
    radioTechnology: null,
    wifiStandard: '802.11ax',
    signalPercent: 87,
    signalDbm: null,
    frequencyMhz: null,
    channel: 44,
  });
  assert.equal(normalizeWindowsNetworkInterface({ name: 'WWAN', description: 'Yota 4G LTE modem' }).radioTechnology, '4G / LTE');
  assert.equal(normalizeWindowsNetworkInterface(null), null);
  assert.equal(normalizeWindowsNetworkInterface({}), null);
});

test('route and Wi-Fi metadata parsers accept bounded platform data without exposing SSIDs', () => {
  assert.deepEqual(normalizeNetworkRoute({ family: 4, dev: 'wlan0', gateway: '192.168.1.1', metric: 20, interfaceMetric: 5 }), {
    family: 4,
    interfaceName: 'wlan0',
    interfaceIndex: null,
    gateway: '192.168.1.1',
    metric: 20,
    interfaceMetric: 5,
    totalMetric: 25,
  });
  assert.equal(normalizeNetworkRoute({ family: 4, dev: 'bad name', gateway: '8.8.8.8' }), null);
  assert.deepEqual(parseIwdLink('Connected to aa:bb:cc:dd:ee:ff\n  freq: 5180\n  signal: -54 dBm\n  tx bitrate: 866.7 MBit/s VHT-MCS 9 80MHz'), {
    signalDbm: -54,
    frequencyMhz: 5180,
    channel: 36,
    wifiStandard: '802.11ac (Wi‑Fi 5)',
    wifiTxRate: '866.7 MBit/s VHT-MCS 9 80MHz',
  });
  const windows = parseWindowsWirelessMetadata('Name : Wi-Fi\nRadio type : 802.11ax\nSignal : 91%\nChannel : 149\nBand : 5 GHz');
  assert.equal(windows.wifiStandard, '802.11ax');
  assert.equal(windows.signalPercent, 91);
  assert.equal(windows.channel, 149);
  assert.equal(windows.frequencyMhz, 5000);
  assert.equal(JSON.stringify(windows).includes('SSID'), false);
  assert.deepEqual(parseMacRoute('gateway: 192.168.1.1\ninterface: en0\n', 4)?.interfaceName, 'en0');
  assert.deepEqual(parseMacHardwarePorts('Hardware Port: Wi-Fi\nDevice: en0\nEthernet Address: aa:bb\n\nHardware Port: Ethernet\nDevice: en1'), [
    { name: 'en0', description: 'Wi-Fi', kind: 'wifi', type: '802.11' },
    { name: 'en1', description: 'Ethernet', kind: null, type: 'Ethernet' },
  ]);
  const mac = parseMacWirelessMetadata('agrCtlRSSI: -62\nPHY Mode: 802.11ax\nChannel: 44\nlastTxRate: 780');
  assert.equal(mac.signalDbm, -62);
  assert.equal(mac.wifiStandard, '802.11ax');
  assert.equal(mac.channel, 44);
  assert.equal(parseMacWirelessMetadata('Tx Rate: 780 Mbps').linkSpeed, '780 Mbps');
});

test('Windows lookup reports both default routes, metrics, adapter speed, and Wi-Fi status', async () => {
  const calls = [];
  const snapshot = {
    interfaces: [
      { name: 'Wi-Fi', description: 'Intel Wireless Adapter', interfaceIndex: 7, physicalMediaType: 'Native 802.11', linkSpeed: '866 Mbps', status: 'Up' },
      { name: 'WireGuard', description: 'WireGuard Tunnel', interfaceIndex: 22, status: 'Up' },
    ],
    routes: {
      ipv4: [{ family: 4, interfaceIndex: 7, interfaceName: 'Wi-Fi', gateway: '192.168.1.1', metric: 20, interfaceMetric: 10 }],
      ipv6: [{ family: 6, interfaceIndex: 22, interfaceName: 'WireGuard', gateway: 'fe80::1', metric: 500, interfaceMetric: 10 }],
    },
  };
  const adapter = await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: commandFixture({
      'powershell.exe': JSON.stringify(snapshot),
      'netsh.exe wlan show interfaces': 'Name : Wi-Fi\nRadio type : 802.11ax\nSignal : 87%\nChannel : 44\nBand : 5 GHz',
    }, calls),
  });

  const powershellQuery = calls.find(({ executable }) => executable === 'powershell.exe')?.args.at(-1) || '';
  assert.match(powershellQuery, /Get-DefaultRoutes 'IPv4' 4/);
  assert.match(powershellQuery, /Get-DefaultRoutes 'IPv6' 6/);
  assert.ok(calls.some(({ executable }) => executable === 'netsh.exe'));
  assert.equal(adapter.kind, 'wifi');
  assert.equal(adapter.name, 'Wi-Fi');
  assert.equal(adapter.linkSpeed, '866 Mbps');
  assert.equal(adapter.wifiStandard, '802.11ax');
  assert.equal(adapter.signalPercent, 87);
  assert.deepEqual(adapter.routes.ipv4[0], {
    family: 4, interfaceName: 'Wi-Fi', interfaceIndex: 7, gateway: '192.168.1.1', metric: 20, interfaceMetric: 10, totalMetric: 30,
  });
  assert.equal(adapter.routes.ipv6[0].interfaceName, 'WireGuard');
  assert.deepEqual(adapter.routeInterfaces.map((route) => route.kind), ['wifi', 'vpn']);
  assert.equal(JSON.stringify(adapter).includes('SSID'), false);
});

test('Linux lookup parses IPv4/IPv6 routes and reads iw/ethtool metadata without a shell', async () => {
  const calls = [];
  const adapter = await getActiveNetworkInterface({
    platform: 'linux',
    execFileImpl: commandFixture({
      'ip -j -4 route show default': '[{"dst":"default","gateway":"192.168.1.1","dev":"wlan0","metric":100}]',
      'ip -j -6 route show default': '[{"dst":"default","gateway":"fe80::1","dev":"wlan0","metric":600}]',
      'ip -j link show': '[{"ifindex":3,"ifname":"wlan0","operstate":"UP","link_type":"ether"},{"ifindex":4,"ifname":"wg0","operstate":"UP","link_type":"none"}]',
      'ethtool wlan0': 'Speed: 1000Mb/s\nLink detected: yes',
      'iw dev wlan0 link': 'Connected to aa:bb:cc:dd:ee:ff\n  freq: 5955\n  signal: -49 dBm\n  tx bitrate: 1200.9 MBit/s HE-MCS 11 80MHz',
    }, calls),
  });

  assert.equal(adapter.platform, 'linux');
  assert.equal(adapter.name, 'wlan0');
  assert.equal(adapter.kind, 'wifi');
  assert.equal(adapter.linkSpeed, '1000Mb/s');
  assert.equal(adapter.wifiStandard, '802.11ax (Wi‑Fi 6/6E)');
  assert.equal(adapter.signalDbm, -49);
  assert.equal(adapter.routes.ipv4[0].gateway, '192.168.1.1');
  assert.equal(adapter.routes.ipv6[0].family, 6);
  assert.ok(calls.every(({ options }) => !options.shell));
});

test('macOS lookup parses BSD routes, Wi-Fi device metadata, and gracefully omits metrics', async () => {
  const adapter = await getActiveNetworkInterface({
    platform: 'darwin',
    execFileImpl: commandFixture({
      'route -n get -inet default': 'gateway: 192.168.1.1\ninterface: en0\n',
      'route -n get -inet6 default': 'gateway: fe80::1\ninterface: en0\n',
      'ifconfig -a': 'en0: flags=8863<UP,BROADCAST,RUNNING>\n\tmedia: autoselect (1000baseT <full-duplex>)\n\tstatus: active\n',
      'networksetup -listallhardwareports': 'Hardware Port: Wi-Fi\nDevice: en0\nEthernet Address: aa:bb:cc:dd:ee:ff\n',
      'wdutil info': 'PHY Mode: 802.11ax\nagrCtlRSSI: -58\nChannel: 149\nlastTxRate: 800\n',
    }),
  });
  assert.equal(adapter.platform, 'darwin');
  assert.equal(adapter.kind, 'wifi');
  assert.equal(adapter.name, 'en0');
  assert.equal(adapter.routes.ipv4[0].gateway, '192.168.1.1');
  assert.equal(adapter.routes.ipv4[0].metric, null);
  assert.equal(adapter.wifiStandard, '802.11ax');
  assert.equal(adapter.signalDbm, -58);
  assert.equal(JSON.stringify(adapter).includes('aa:bb:cc'), false);
});

test('network-interface lookup tolerates command and JSON failures and unknown platforms', async () => {
  assert.equal(await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: (_executable, _args, _options, callback) => callback(Object.assign(new Error('not installed'), { code: 'ENOENT' })),
  }), null);
  assert.equal(await getActiveNetworkInterface({
    platform: 'win32',
    execFileImpl: (_executable, _args, _options, callback) => callback(null, 'not json'),
  }), null);
  assert.equal(await getActiveNetworkInterface({ platform: 'freebsd' }), null);
});
