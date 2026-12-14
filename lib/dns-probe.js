'use strict';

const { randomBytes } = require('node:crypto');

const MAX_ADAPTIVE_TIMEOUT_MS = 5000;
const MAX_TRANSIENT_RETRIES = 2;
const MAX_LATENCY_SAMPLES_PER_RESOLVER = 8;
const MAX_RESOLVER_HISTORY_KEYS = 256;
const RETRYABLE_DNS_ERRORS = new Set([
  'TIMEOUT',
  'ETIMEDOUT',
  'TCP_CONNECT_TIMEOUT',
  'TCP_RESPONSE_TIMEOUT',
  'ECONNRESET',
]);
const resolverLatencyHistory = new Map();

function resolverHistoryKey(address, transport) {
  return `${String(transport || 'udp').toLowerCase()}:${String(address || '').toLowerCase()}`;
}

function rememberResolverLatency(address, transport, milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
  const key = resolverHistoryKey(address, transport);
  const samples = resolverLatencyHistory.get(key) || [];
  samples.push(milliseconds);
  resolverLatencyHistory.set(key, samples.slice(-MAX_LATENCY_SAMPLES_PER_RESOLVER));
  if (resolverLatencyHistory.size > MAX_RESOLVER_HISTORY_KEYS) {
    resolverLatencyHistory.delete(resolverLatencyHistory.keys().next().value);
  }
}

function getAdaptiveDnsTimeoutMs(address, transport, baseTimeoutMs, enabled = true) {
  const base = Number.isFinite(baseTimeoutMs) ? Math.max(1, baseTimeoutMs) : 2000;
  if (!enabled) return base;
  const samples = resolverLatencyHistory.get(resolverHistoryKey(address, transport));
  if (!samples?.length) return base;
  const sorted = [...samples].sort((a, b) => a - b);
  const p90 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)];
  return Math.min(MAX_ADAPTIVE_TIMEOUT_MS, Math.max(base, Math.ceil(p90 * 1.5 + 150)));
}

function increaseAdaptiveDnsTimeoutMs(currentTimeoutMs, enabled = true) {
  if (!enabled || currentTimeoutMs >= MAX_ADAPTIVE_TIMEOUT_MS) return currentTimeoutMs;
  return Math.min(MAX_ADAPTIVE_TIMEOUT_MS, Math.max(currentTimeoutMs + 250, Math.ceil(currentTimeoutMs * 1.5)));
}

function isRetryableDnsFailure(result) {
  return Boolean(result && result.responded !== true && RETRYABLE_DNS_ERRORS.has(String(result.errorCode || '').toUpperCase()));
}

function getDnsRetryDelayMs(retryNumber, random = Math.random) {
  const attempt = Math.max(1, Math.floor(Number(retryNumber) || 1));
  const baseMs = Math.min(500, 60 * (2 ** (attempt - 1)));
  const randomValue = Math.min(1, Math.max(0, Number(random()) || 0));
  return Math.round(baseMs * (0.8 + randomValue * 0.4));
}

function createCacheMissDomain(domain, token = randomBytes(6).toString('hex')) {
  if (typeof domain !== 'string' || !domain.trim()) return null;
  const normalized = domain.trim().replace(/\.$/, '').toLowerCase();
  const label = `dnspulse-${String(token).toLowerCase().replace(/[^a-f0-9-]/g, '').slice(0, 24)}`;
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) return null;
  const candidate = `${label}.${normalized}`;
  if (candidate.length > 253 || candidate.split('.').some((part) => !part || part.length > 63)) return null;
  return candidate;
}

function getRouteFamilyAvailability(profile) {
  const routes = profile?.routes;
  if (!routes || typeof routes !== 'object') return null;
  const ipv4Known = Array.isArray(routes.ipv4);
  const ipv6Known = Array.isArray(routes.ipv6);
  if (!ipv4Known && !ipv6Known) return null;
  return {
    detected: true,
    ipv4: ipv4Known ? routes.ipv4.length > 0 : null,
    ipv6: ipv6Known ? routes.ipv6.length > 0 : null,
  };
}

function createDnsQueryRateLimiter({ intervalMs = 25, now = Date.now, sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)) } = {}) {
  const interval = Math.max(0, Number(intervalMs) || 0);
  let nextSlotAt = 0;
  return async function waitForDnsQuerySlot() {
    const currentTime = now();
    const slotAt = Math.max(currentTime, nextSlotAt);
    nextSlotAt = slotAt + interval;
    const waitMs = slotAt - currentTime;
    if (waitMs > 0) await sleep(waitMs);
  };
}

function isFamilyRouteAvailable(routeAvailability, family) {
  if (!routeAvailability?.detected) return null;
  const value = routeAvailability[`ipv${family}`];
  return typeof value === 'boolean' ? value : null;
}

function summarizeResolverPath(probes) {
  const observations = [];
  for (const probe of Array.isArray(probes) ? probes : []) {
    const identityAddresses = [...new Set((probe.resolverIdentity?.identityAddresses || []).filter((address) => typeof address === 'string' && address))];
    for (const identityAddress of identityAddresses) {
      observations.push({
        identityAddress,
        target: probe.address || (probe.local ? 'local-system-resolver' : null),
        role: probe.role || 'unknown',
      });
    }
  }
  const byIdentity = new Map();
  for (const observation of observations) {
    if (!observation.target) continue;
    const targets = byIdentity.get(observation.identityAddress) || new Map();
    targets.set(observation.target, observation.role);
    byIdentity.set(observation.identityAddress, targets);
  }
  const sharedIdentities = [...byIdentity.entries()]
    .filter(([, targets]) => targets.size > 1)
    .map(([identityAddress, targets]) => ({ identityAddress, targets: [...targets.entries()].map(([target, role]) => ({ target, role })) }));
  return {
    tested: observations.length > 0,
    status: sharedIdentities.length ? 'shared-upstream' : (observations.length ? 'distinct-upstream' : 'unavailable'),
    possibleInterception: sharedIdentities.length > 0,
    sharedIdentities,
  };
}

function medianNumber(values) {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function hasDnsTransportIssue(metric) {
  if (!metric || metric.skipped || metric.tested === false) return false;
  if (metric.responded !== true || metric.truncated || (Number.isFinite(metric.retryCount) && metric.retryCount > 0)) return true;
  return Object.entries(metric.replyOutcomes || {}).some(([code, count]) => (
    count > 0 && RETRYABLE_DNS_ERRORS.has(String(code).toUpperCase())
  ));
}

function hasDnsMeasurementTimeout(result) {
  const dns = result?.dns;
  if (!dns?.tested || dns.skipped) return false;
  const checks = [
    dns,
    ...Object.values(dns.transportChecks || {}),
    dns.udpFallback,
    dns.tcpFallback,
  ];
  return checks.some((metric) => hasDnsTransportIssue(metric));
}

function nextAdaptiveConcurrency(current, maximum, results, timeoutMs) {
  const limit = Math.max(1, Math.min(maximum, Math.floor(current) || 1));
  const dnsResults = results.filter((result) => result?.dns?.tested && !result.dns.skipped);
  if (!dnsResults.length) return limit;
  const timeouts = dnsResults.filter(hasDnsMeasurementTimeout).length;
  const medianRtt = medianNumber(dnsResults.map((result) => result.dns.ms));
  // A timeout alone cannot identify local overload: it may be specific to this
  // resolver or route. Avoid shrinking the whole scan on isolated failures;
  // back off when successful replies also show consistently high latency.
  if (Number.isFinite(medianRtt) && medianRtt >= timeoutMs * 0.85) {
    return Math.max(1, Math.floor(limit / 2));
  }
  if (timeouts === 0 && (!Number.isFinite(medianRtt) || medianRtt <= timeoutMs * 0.5)) {
    return Math.min(maximum, limit + 1);
  }
  return limit;
}

module.exports = {
  MAX_ADAPTIVE_TIMEOUT_MS,
  MAX_TRANSIENT_RETRIES,
  createCacheMissDomain,
  createDnsQueryRateLimiter,
  getAdaptiveDnsTimeoutMs,
  getDnsRetryDelayMs,
  getRouteFamilyAvailability,
  increaseAdaptiveDnsTimeoutMs,
  isFamilyRouteAvailable,
  isRetryableDnsFailure,
  nextAdaptiveConcurrency,
  rememberResolverLatency,
  resolverLatencyHistory,
  summarizeResolverPath,
};
