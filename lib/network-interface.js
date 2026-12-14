'use strict';

const { execFile } = require('node:child_process');

const POWERSHELL_QUERY = String.raw`
$ErrorActionPreference = 'Stop'
try {
  $route = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -PolicyStore ActiveStore -ErrorAction SilentlyContinue |
    Sort-Object RouteMetric, InterfaceIndex |
    Select-Object -First 1
  if (-not $route) {
    $route = Get-NetRoute -AddressFamily IPv6 -DestinationPrefix '::/0' -PolicyStore ActiveStore -ErrorAction SilentlyContinue |
      Sort-Object RouteMetric, InterfaceIndex |
      Select-Object -First 1
  }
  if ($route) {
    $adapter = Get-NetAdapter -InterfaceIndex $route.InterfaceIndex -ErrorAction Stop
    [pscustomobject]@{
      name = [string]$adapter.Name
      description = [string]$adapter.InterfaceDescription
      mediaType = [string]$adapter.MediaType
      physicalMediaType = [string]$adapter.PhysicalMediaType
      linkSpeed = [string]$adapter.LinkSpeed
    } | ConvertTo-Json -Compress
  }
} catch {
  exit 1
}
`;

function cleanText(value, maxLength = 80) {
  return typeof value === 'string' && value.trim()
    ? value.trim().replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').slice(0, maxLength)
    : null;
}

function classifyNetworkInterface(adapter) {
  const signal = [adapter?.name, adapter?.description, adapter?.mediaType, adapter?.physicalMediaType]
    .filter((value) => value !== null && value !== undefined)
    .map(String)
    .join(' ');
  if (/\b(?:wwan|cellular|mobile(?: broadband| connection)?|(?:remote )?ndis(?: based)?|rndis|lte|4g|5g|yota)\b/i.test(signal)) return 'cellular';
  if (/\b(?:wi-?fi|wireless|wlan|802\.11)\b/i.test(signal)) return 'wifi';
  if (/\b(?:ethernet|802\.3|lan)\b/i.test(signal)) return 'ethernet';
  return 'other';
}

function detectRadioTechnology(adapter) {
  const signal = [adapter?.name, adapter?.description, adapter?.mediaType, adapter?.physicalMediaType]
    .filter((value) => value !== null && value !== undefined)
    .map(String)
    .join(' ');
  if (/\b(?:5g|nr)\b/i.test(signal)) return '5G';
  if (/\b(?:4g|lte)\b/i.test(signal)) return '4G / LTE';
  if (/\b(?:3g|umts|wcdma)\b/i.test(signal)) return '3G';
  if (/\b(?:2g|gsm)\b/i.test(signal)) return '2G';
  return null;
}

function normalizeWindowsNetworkInterface(adapter) {
  if (!adapter || typeof adapter !== 'object' || Array.isArray(adapter)) return null;
  const name = cleanText(adapter.name);
  const description = cleanText(adapter.description, 120);
  const linkSpeed = cleanText(adapter.linkSpeed, 40);
  const kind = classifyNetworkInterface(adapter);
  const radioTechnology = kind === 'cellular' ? detectRadioTechnology(adapter) : null;
  if (!name && !description && kind === 'other' && !linkSpeed) return null;
  return { kind, name, description, linkSpeed, radioTechnology };
}

function getActiveNetworkInterface({ platform = process.platform, execFileImpl = execFile, timeoutMs = 2500 } = {}) {
  if (platform !== 'win32') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      execFileImpl(
        'powershell.exe',
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', POWERSHELL_QUERY],
        { timeout: timeoutMs, windowsHide: true, maxBuffer: 16 * 1024, encoding: 'utf8' },
        (error, stdout = '') => {
          if (error || typeof stdout !== 'string' || !stdout.trim()) {
            resolve(null);
            return;
          }
          try {
            resolve(normalizeWindowsNetworkInterface(JSON.parse(stdout.trim())));
          } catch {
            resolve(null);
          }
        },
      );
    } catch {
      resolve(null);
    }
  });
}

module.exports = {
  classifyNetworkInterface,
  detectRadioTechnology,
  getActiveNetworkInterface,
  normalizeWindowsNetworkInterface,
};
