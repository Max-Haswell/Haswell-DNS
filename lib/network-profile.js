'use strict';

const net = require('node:net');

function normalizeIpForComparison(address) {
  return String(address || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0].replace(/^::ffff:/, '');
}

function isLocalDeviceAddress(address, interfaceAddresses = []) {
  const normalized = normalizeIpForComparison(address);
  if (net.isIP(normalized) === 4 && normalized.split('.')[0] === '127') return true;
  if (normalized === '::1') return true;
  return interfaceAddresses.some((localAddress) => normalizeIpForComparison(localAddress) === normalized);
}

function maskLocalSystemDnsServers(addresses, interfaceAddresses = []) {
  return addresses.map((address) => (
    isLocalDeviceAddress(address, interfaceAddresses)
      ? { address: null, local: true }
      : { address, local: false }
  ));
}

function isPublicIpv4(address) {
  if (net.isIP(address) !== 4) return false;
  const octets = address.split('.').map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

module.exports = {
  isLocalDeviceAddress,
  isPublicIpv4,
  maskLocalSystemDnsServers,
  normalizeIpForComparison,
};
