'use strict';

const { execFile } = require('node:child_process');
const net = require('node:net');

const ROUTE_LIMIT = 8;
const INTERFACE_LIMIT = 64;
const COMMAND_TIMEOUT_MS = 2500;
const POWERSHELL_QUERY = String.raw`
$ErrorActionPreference = 'Stop'
function Get-DefaultRoutes($familyName, $familyNumber) {
  $prefix = if ($familyNumber -eq 4) { '0.0.0.0/0' } else { '::/0' }
  @(Get-NetRoute -AddressFamily $familyName -DestinationPrefix $prefix -PolicyStore ActiveStore -ErrorAction SilentlyContinue |
    Sort-Object RouteMetric, InterfaceIndex |
    Select-Object -First 8 |
    ForEach-Object {
      $ipInterface = Get-NetIPInterface -AddressFamily $familyName -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue | Select-Object -First 1
      [pscustomobject]@{
        family = $familyNumber
        interfaceIndex = [int]$_.InterfaceIndex
        gateway = [string]$_.NextHop
        metric = [int]$_.RouteMetric
        interfaceMetric = if ($ipInterface) { [int]$ipInterface.InterfaceMetric } else { 0 }
        interfaceName = [string]$_.InterfaceAlias
      }
    })
}
$routes = [pscustomobject]@{ ipv4 = @(Get-DefaultRoutes 'IPv4' 4); ipv6 = @(Get-DefaultRoutes 'IPv6' 6) }
$interfaces = @(Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue |
  Where-Object { $_.Status -ne 'Not Present' } |
  Select-Object -First 64 |
  ForEach-Object {
    [pscustomobject]@{
      name = [string]$_.Name
      description = [string]$_.InterfaceDescription
      interfaceIndex = [int]$_.ifIndex
      mediaType = [string]$_.MediaType
      physicalMediaType = [string]$_.PhysicalMediaType
      linkSpeed = [string]$_.LinkSpeed
      status = [string]$_.Status
    }
  })
[pscustomobject]@{ interfaces = $interfaces; routes = $routes } | ConvertTo-Json -Depth 5 -Compress
`;

function cleanText(value, maxLength = 120) {
  return typeof value === 'string' && value.trim()
    ? value.trim().replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').slice(0, maxLength)
    : null;
}

function normalizeInterfaceName(value) {
  const name = cleanText(typeof value === 'number' ? String(value) : value, 64);
  return name && /^[a-zA-Z0-9_.:@-]+$/.test(name) ? name : null;
}

function getAdapterSignal(adapter) {
  return [adapter?.name, adapter?.description, adapter?.mediaType, adapter?.physicalMediaType, adapter?.type]
    .filter((value) => value !== null && value !== undefined)
    .map(String)
    .join(' ');
}

function classifyNetworkInterface(adapter) {
  const signal = getAdapterSignal(adapter);
  if (/\b(?:wireguard\d*|wintun|openvpn|tailscale\d*|zerotier\d*|protonvpn|nordvpn|nordlynx\d*|expressvpn|anyconnect|globalprotect|forticlient|vpn(?: adapter| connection|\d*)?)\b/i.test(signal)) return 'vpn';
  if (/\b(?:u?tun(?:nel)?\d*|wg\d*|tap\d*|ipsec|sstp|ppp(?:oe)?\d*|teredo|isatap|6to4|gre\d*)\b/i.test(signal)) return 'tunnel';
  if (/\b(?:virtual switch|vmswitch|hyper-v virtual|bridge virtual|bridge\d*|br\d+|virbr\d*)\b/i.test(signal)) return 'virtual-switch';
  if (/\b(?:veth\w*|virtualbox|vmware|docker|podman|container|host-only|loopback|npcap|virtual adapter|virtual ethernet|hyper-v|\bvirtio\b|\bbr-?[a-f0-9]{4,}\b)\b/i.test(signal)) return 'virtual';
  if (/\b(?:wwan\w*|cellular|mobile(?: broadband| connection)?|(?:remote )?ndis(?: based)?|rndis|lte|4g|5g|yota|modem)\b/i.test(signal)) return 'cellular';
  if (/\b(?:wi-?fi|wireless|wlan|802\.11|\bwl\w*)\b/i.test(signal)) return 'wifi';
  if (/\b(?:ethernet|ether|802\.3|\blan\b|\ben\d+|eth\d+|en(?:p\d+s\d+(?:f\d+)?|o\d+|s\d+|x[0-9a-f]+))\b/i.test(signal)) return 'ethernet';
  return 'other';
}

function detectRadioTechnology(adapter) {
  const signal = getAdapterSignal(adapter);
  if (/\b(?:5g|nr(?:\s|$))\b/i.test(signal)) return '5G';
  if (/\b(?:4g|lte|lte-a|lte advanced)\b/i.test(signal)) return '4G / LTE';
  if (/\b(?:3g|umts|wcdma|hspa)\b/i.test(signal)) return '3G';
  if (/\b(?:2g|gsm|edge)\b/i.test(signal)) return '2G';
  return null;
}

function normalizePercent(value) {
  const number = typeof value === 'string' && value.trim().endsWith('%') ? Number(value.trim().slice(0, -1)) : Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100 ? number : null;
}

function normalizeFiniteNumber(value, minimum = 0, maximum = 10_000_000) {
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
}

function normalizeNetworkRoute(route, familyHint = null) {
  if (!route || typeof route !== 'object' || Array.isArray(route)) return null;
  const familyValue = Number(route.family ?? familyHint);
  const family = familyValue === 4 || familyValue === 6 ? familyValue : null;
  const gatewayText = cleanText(route.gateway ?? route.nextHop, 64);
  const gateway = gatewayText && net.isIP(gatewayText.replace(/^\[|\]$/g, '').split('%')[0]) ? gatewayText : null;
  const metric = normalizeFiniteNumber(route.metric ?? route.routeMetric, 0, 1_000_000);
  const interfaceMetric = normalizeFiniteNumber(route.interfaceMetric, 0, 1_000_000);
  const interfaceIndex = normalizeFiniteNumber(route.interfaceIndex ?? route.ifIndex, 0, 0x7fffffff);
  const interfaceName = normalizeInterfaceName(route.interfaceName ?? route.interfaceAlias ?? route.dev ?? route.ifname);
  if (!family || (!interfaceName && interfaceIndex === null)) return null;
  return {
    family,
    interfaceName,
    interfaceIndex,
    gateway,
    metric,
    interfaceMetric,
    totalMetric: metric === null ? null : metric + (interfaceMetric || 0),
  };
}

function normalizeAdapterMetadata(adapter) {
  if (!adapter || typeof adapter !== 'object' || Array.isArray(adapter)) return null;
  const name = normalizeInterfaceName(adapter.name ?? adapter.ifname);
  const description = cleanText(adapter.description ?? adapter.interfaceDescription, 160);
  const signal = getAdapterSignal(adapter);
  const kind = classifyNetworkInterface(adapter);
  const linkSpeed = cleanText(adapter.linkSpeed ?? adapter.speed, 48);
  const radioTechnology = cleanText(adapter.radioTechnology, 32) || (kind === 'cellular' ? detectRadioTechnology(adapter) : null);
  const signalPercent = normalizePercent(adapter.signalPercent ?? adapter.signal);
  const signalDbm = normalizeFiniteNumber(adapter.signalDbm, -150, 0);
  const frequencyMhz = normalizeFiniteNumber(adapter.frequencyMhz ?? adapter.frequency, 100, 100_000);
  const channel = normalizeFiniteNumber(adapter.channel, 1, 1000);
  const wifiStandard = cleanText(adapter.wifiStandard, 32);
  const interfaceIndex = normalizeFiniteNumber(adapter.interfaceIndex ?? adapter.ifIndex, 0, 0x7fffffff);
  const status = cleanText(adapter.status ?? adapter.operstate, 32);
  if (!name && !description && kind === 'other' && !linkSpeed && !status) return null;
  return {
    kind,
    name,
    description,
    status,
    interfaceIndex,
    linkSpeed,
    radioTechnology,
    wifiStandard,
    signalPercent,
    signalDbm,
    frequencyMhz,
    channel,
  };
}

function normalizeWindowsNetworkInterface(adapter) {
  return normalizeAdapterMetadata(adapter);
}

function parseWindowsWirelessMetadata(output) {
  const text = typeof output === 'string' ? output.slice(0, 32_000) : '';
  const findValue = (patterns) => {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match?.[1]) return cleanText(match[1], 64);
    }
    return null;
  };
  const signalPercent = normalizePercent(findValue([/(?:^|\n)\s*(?:Signal|Сигнал)\s*:\s*(\d{1,3}%?)/i]));
  const wifiStandard = findValue([/(?:Radio type|Тип радиосвязи|Стандарт радио)\s*:\s*([^\r\n]+)/i]);
  const frequencyText = findValue([/(?:Band|Диапазон)\s*:\s*([^\r\n]+)/i]);
  const channel = normalizeFiniteNumber(findValue([/(?:Channel|Канал)\s*:\s*(\d+)/i]), 1, 1000);
  const rxRate = findValue([/(?:Receive rate|Скорость приёма|Скорость приема)\s*\(Mbps\)\s*:\s*([\d.]+)/i]);
  const txRate = findValue([/(?:Transmit rate|Скорость передачи)\s*\(Mbps\)\s*:\s*([\d.]+)/i]);
  const name = findValue([/(?:^|\n)\s*(?:Name|Имя интерфейса)\s*:\s*([^\r\n]+)/i]);
  return {
    name,
    signalPercent,
    wifiStandard,
    channel,
    frequencyMhz: frequencyText && /6\s*GHz/i.test(frequencyText) ? 6000 : (frequencyText && /5\s*GHz/i.test(frequencyText) ? 5000 : (frequencyText && /2\.4\s*GHz/i.test(frequencyText) ? 2400 : null)),
    linkSpeed: rxRate || txRate ? `${rxRate || '—'} / ${txRate || '—'} Mbps` : null,
  };
}

function parseIwdLink(output) {
  const text = typeof output === 'string' ? output.slice(0, 8000) : '';
  const frequencyMhz = normalizeFiniteNumber(text.match(/^\s*freq:\s*(\d+)/im)?.[1], 100, 100_000);
  const channel = frequencyMhz
    ? (frequencyMhz === 2484 ? 14 : (frequencyMhz >= 5955 ? Math.round((frequencyMhz - 5950) / 5) : (frequencyMhz >= 5000 ? Math.round((frequencyMhz - 5000) / 5) : Math.round((frequencyMhz - 2407) / 5))))
    : null;
  const signalDbm = normalizeFiniteNumber(text.match(/^\s*signal:\s*(-?\d+(?:\.\d+)?)\s*dBm/im)?.[1], -150, 0);
  const bitrate = cleanText(text.match(/^\s*tx bitrate:\s*([^\r\n]+)/im)?.[1], 48);
  const wifiStandard = bitrate && /EHT-/i.test(bitrate) ? '802.11be (Wi‑Fi 7)'
    : (bitrate && /HE-/i.test(bitrate) ? '802.11ax (Wi‑Fi 6/6E)'
      : (bitrate && /VHT-/i.test(bitrate) ? '802.11ac (Wi‑Fi 5)'
        : (bitrate && /HT-/i.test(bitrate) ? '802.11n (Wi‑Fi 4)' : null)));
  return { signalDbm, frequencyMhz, channel: channel && channel > 0 ? channel : null, wifiStandard, wifiTxRate: bitrate };
}

function parseMacWirelessMetadata(output) {
  const text = typeof output === 'string' ? output.slice(0, 12_000) : '';
  const findValue = (pattern) => cleanText(text.match(pattern)?.[1], 64);
  const signalDbm = normalizeFiniteNumber(findValue(/(?:agrCtlRSSI|RSSI)\s*:\s*(-?\d+)/i), -150, 0);
  const wifiStandard = findValue(/(?:PHY Mode|phy mode|802\.11 mode)\s*:\s*([^\r\n]+)/i);
  const channel = normalizeFiniteNumber(findValue(/(?:Channel|channel)\s*:\s*(\d+)/i), 1, 1000);
  const frequencyMhz = normalizeFiniteNumber(findValue(/(?:Frequency|frequency)\s*:\s*(\d+)/i), 100, 100_000);
  const linkSpeed = findValue(/(?:lastTxRate|Tx Rate|tx rate)\s*:\s*([\d.]+\s*(?:Mbps|Mbit\/s)?)/i);
  const normalizedLinkSpeed = linkSpeed
    ? (/\b(?:Mbps|Mbit\/s)$/i.test(linkSpeed) ? linkSpeed : `${linkSpeed} Mbps`)
    : null;
  return { signalDbm, wifiStandard, channel, frequencyMhz, linkSpeed: normalizedLinkSpeed };
}

function parseJsonArray(text) {
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' ? [parsed] : []);
  } catch {
    return [];
  }
}

function parseLinuxRoutes(text, family) {
  return parseJsonArray(text).map((route) => normalizeNetworkRoute({
    ...route,
    family,
    interfaceName: route.dev ?? route.ifname,
    gateway: route.gateway ?? route.via,
    metric: route.metric,
  }, family)).filter(Boolean);
}

function parseMacRoute(text, family) {
  const output = typeof text === 'string' ? text : '';
  const get = (key) => cleanText(output.match(new RegExp(`^\\s*${key}\\s*:\\s*(.+)$`, 'im'))?.[1], 64);
  const interfaceName = get('interface');
  if (!interfaceName) return null;
  return normalizeNetworkRoute({ family, interfaceName, gateway: get('gateway'), metric: null }, family);
}

function parseMacHardwarePorts(text) {
  const blocks = typeof text === 'string' ? text.split(/\n\s*\n/) : [];
  const interfaces = [];
  for (const block of blocks) {
    const port = cleanText(block.match(/^\s*Hardware Port:\s*(.+)$/im)?.[1], 80);
    const name = normalizeInterfaceName(block.match(/^\s*Device:\s*(.+)$/im)?.[1]);
    if (!name) continue;
    interfaces.push({
      name,
      description: port,
      kind: /wi-?fi|airport/i.test(port || '') ? 'wifi' : null,
      type: /wi-?fi|airport/i.test(port || '') ? '802.11' : port,
    });
  }
  return interfaces;
}

function makeProfile(interfaces, routes, platform) {
  const normalizedInterfaces = interfaces.map(normalizeAdapterMetadata).filter(Boolean);
  const routeLists = {
    ipv4: routes.ipv4.map((route) => normalizeNetworkRoute(route, 4)).filter(Boolean).sort(compareRoutes).slice(0, ROUTE_LIMIT),
    ipv6: routes.ipv6.map((route) => normalizeNetworkRoute(route, 6)).filter(Boolean).sort(compareRoutes).slice(0, ROUTE_LIMIT),
  };
  const routeEntries = [...routeLists.ipv4, ...routeLists.ipv6].sort(compareRoutes);
  const primaryRoute = routeEntries[0] || null;
  const activeInterface = primaryRoute
    ? normalizedInterfaces.find((adapter) => (primaryRoute.interfaceIndex !== null && adapter.interfaceIndex === primaryRoute.interfaceIndex)
      || (primaryRoute.interfaceName && adapter.name === primaryRoute.interfaceName))
    : null;
  const selected = activeInterface || normalizedInterfaces.find((adapter) => /^(?:up|connected|active)$/i.test(adapter.status || '')) || null;
  if (!selected && normalizedInterfaces.length === 0 && routeEntries.length === 0) return null;
  const routeInterfaces = routeEntries.map((route) => ({
    ...route,
    kind: normalizedInterfaces.find((adapter) => adapter.name === route.interfaceName || adapter.interfaceIndex === route.interfaceIndex)?.kind || null,
  }));
  return {
    ...(selected || { kind: 'other', name: primaryRoute?.interfaceName || null, description: null, status: null, interfaceIndex: primaryRoute?.interfaceIndex ?? null, linkSpeed: null, radioTechnology: null, wifiStandard: null, signalPercent: null, signalDbm: null, frequencyMhz: null, channel: null }),
    platform,
    routes: routeLists,
    routeInterfaces,
    alternateInterfaces: normalizedInterfaces.filter((adapter) => adapter.name !== selected?.name).slice(0, 12),
  };
}

function compareRoutes(a, b) {
  if (a.totalMetric !== null && b.totalMetric !== null && a.totalMetric !== b.totalMetric) return a.totalMetric - b.totalMetric;
  if (a.totalMetric !== null && b.totalMetric === null) return -1;
  if (a.totalMetric === null && b.totalMetric !== null) return 1;
  return a.family - b.family;
}

function execCommand(executable, args, execFileImpl = execFile, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      execFileImpl(executable, args, {
        timeout: options.timeoutMs || COMMAND_TIMEOUT_MS,
        maxBuffer: options.maxBuffer || 64 * 1024,
        encoding: 'utf8',
        windowsHide: true,
      }, (error, stdout = '') => {
        if (error) reject(error);
        else resolve(typeof stdout === 'string' ? stdout : String(stdout));
      });
    } catch (error) {
      reject(error);
    }
  });
}

async function runOptional(executable, args, execFileImpl, options) {
  try {
    return await execCommand(executable, args, execFileImpl, options);
  } catch {
    return '';
  }
}

async function getWindowsNetworkProfile(execFileImpl) {
  const [snapshotText, wifiText] = await Promise.all([
    execCommand('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', POWERSHELL_QUERY], execFileImpl, { timeoutMs: 4000, maxBuffer: 64 * 1024 }),
    runOptional('netsh.exe', ['wlan', 'show', 'interfaces'], execFileImpl, { timeoutMs: 3000, maxBuffer: 32 * 1024 }),
  ]);
  let snapshot;
  try { snapshot = JSON.parse(snapshotText.trim()); } catch { return null; }
  const wifi = parseWindowsWirelessMetadata(wifiText);
  const rawInterfaces = Array.isArray(snapshot.interfaces) ? snapshot.interfaces : [snapshot.interfaces].filter(Boolean);
  const interfaces = rawInterfaces.map((adapter) => {
    const isWifi = classifyNetworkInterface(adapter) === 'wifi';
    return isWifi && (!wifi.name || String(adapter.name).toLowerCase() === wifi.name.toLowerCase())
      ? { ...adapter, ...wifi, linkSpeed: wifi.linkSpeed || adapter.linkSpeed }
      : adapter;
  });
  const rawRoutes = snapshot.routes || {};
  const routes = {
    ipv4: Array.isArray(rawRoutes.ipv4) ? rawRoutes.ipv4 : [rawRoutes.ipv4].filter(Boolean),
    ipv6: Array.isArray(rawRoutes.ipv6) ? rawRoutes.ipv6 : [rawRoutes.ipv6].filter(Boolean),
  };
  return makeProfile(interfaces, routes, 'win32');
}

async function getLinuxNetworkProfile(execFileImpl) {
  const [route4Text, route6Text, linksText] = await Promise.all([
    runOptional('ip', ['-j', '-4', 'route', 'show', 'default'], execFileImpl),
    runOptional('ip', ['-j', '-6', 'route', 'show', 'default'], execFileImpl),
    execCommand('ip', ['-j', 'link', 'show'], execFileImpl),
  ]);
  const links = parseJsonArray(linksText).slice(0, INTERFACE_LIMIT);
  const routes = { ipv4: parseLinuxRoutes(route4Text, 4), ipv6: parseLinuxRoutes(route6Text, 6) };
  const routeNames = [...new Set([...routes.ipv4, ...routes.ipv6].map((route) => route.interfaceName).filter(Boolean))].slice(0, 8);
  const targetNames = routeNames.length ? routeNames : links.filter((link) => link.operstate === 'UP').map((link) => link.ifname).slice(0, 4);
  const details = await Promise.all(targetNames.map(async (name) => {
    if (!normalizeInterfaceName(name)) return {};
    const [ethernetText, wirelessText] = await Promise.all([
      runOptional('ethtool', [name], execFileImpl, { timeoutMs: 1800, maxBuffer: 16 * 1024 }),
      runOptional('iw', ['dev', name, 'link'], execFileImpl, { timeoutMs: 1800, maxBuffer: 16 * 1024 }),
    ]);
    const speed = cleanText(ethernetText.match(/^\s*Speed:\s*([^\r\n]+)/im)?.[1], 48);
    return { name, linkSpeed: speed, ...parseIwdLink(wirelessText) };
  }));
  const detailByName = new Map(details.map((detail) => [detail.name, detail]));
  const interfaces = links.map((link) => ({
    name: link.ifname,
    interfaceIndex: link.ifindex,
    description: link.link_type ? `Linux ${link.link_type}` : null,
    type: link.link_type,
    status: link.operstate,
    ...detailByName.get(link.ifname),
  }));
  return makeProfile(interfaces, routes, 'linux');
}

async function getMacNetworkProfile(execFileImpl) {
  const [route4Text, route6Text, ifconfigText, portsText] = await Promise.all([
    runOptional('route', ['-n', 'get', '-inet', 'default'], execFileImpl),
    runOptional('route', ['-n', 'get', '-inet6', 'default'], execFileImpl),
    runOptional('ifconfig', ['-a'], execFileImpl, { timeoutMs: 3000, maxBuffer: 96 * 1024 }),
    runOptional('networksetup', ['-listallhardwareports'], execFileImpl, { timeoutMs: 3000, maxBuffer: 32 * 1024 }),
  ]);
  const routes = {
    ipv4: [parseMacRoute(route4Text, 4)].filter(Boolean),
    ipv6: [parseMacRoute(route6Text, 6)].filter(Boolean),
  };
  const portInterfaces = parseMacHardwarePorts(portsText);
  const blocks = ifconfigText.split(/\n(?=[a-zA-Z0-9_.:-]+: flags=)/);
  const ifconfigByName = new Map();
  for (const block of blocks) {
    const name = normalizeInterfaceName(block.match(/^([a-zA-Z0-9_.:-]+):\s+flags=/)?.[1]);
    if (!name) continue;
    const media = cleanText(block.match(/^\s*media:\s*([^\r\n]+)/im)?.[1], 80);
    const status = cleanText(block.match(/^\s*status:\s*([^\r\n]+)/im)?.[1], 32);
    const speed = media?.match(/(\d+(?:\.\d+)?)\s*(?:baseT|baseTX|GbaseT)/i);
    ifconfigByName.set(name, { name, mediaType: media, status, linkSpeed: speed ? `${speed[1]} Mbps` : null });
  }
  const wifiNames = portInterfaces.filter((adapter) => adapter.kind === 'wifi').map((adapter) => adapter.name);
  const wireless = await Promise.all(wifiNames.slice(0, 4).map(async (name) => {
    const output = await runOptional('wdutil', ['info'], execFileImpl, { timeoutMs: 2200, maxBuffer: 16 * 1024 });
    return { name, ...parseMacWirelessMetadata(output) };
  }));
  const wirelessByName = new Map(wireless.map((adapter) => [adapter.name, adapter]));
  const names = new Map(portInterfaces.map((adapter) => [adapter.name, adapter]));
  for (const name of ifconfigByName.keys()) if (!names.has(name)) names.set(name, { name });
  const interfaces = [...names.values()].map((adapter) => ({
    ...adapter,
    ...ifconfigByName.get(adapter.name),
    ...wirelessByName.get(adapter.name),
  }));
  return makeProfile(interfaces, routes, 'darwin');
}

function getActiveNetworkInterface({ platform = process.platform, execFileImpl = execFile } = {}) {
  if (!['win32', 'linux', 'darwin'].includes(platform)) return Promise.resolve(null);
  const profilePromise = platform === 'win32'
    ? getWindowsNetworkProfile(execFileImpl)
    : (platform === 'linux' ? getLinuxNetworkProfile(execFileImpl) : getMacNetworkProfile(execFileImpl));
  return profilePromise.catch(() => null);
}

module.exports = {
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
};
