'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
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
  summarizeResolverPath,
} = require('../lib/dns-probe');

test('adaptive DNS timeouts are recent, address-and-transport specific, and bounded', () => {
  const address = '192.0.2.44';
  assert.equal(getAdaptiveDnsTimeoutMs(address, 'udp', 1000), 1000);
  rememberResolverLatency(address, 'udp', 1000);
  rememberResolverLatency(address, 'tcp', 4000);

  assert.equal(getAdaptiveDnsTimeoutMs(address, 'udp', 1000), 1650);
  assert.equal(getAdaptiveDnsTimeoutMs(address, 'tcp', 1000), MAX_ADAPTIVE_TIMEOUT_MS);
  assert.equal(getAdaptiveDnsTimeoutMs(address, 'udp', 1000, false), 1000);
  assert.equal(increaseAdaptiveDnsTimeoutMs(1000), 1500);
  assert.equal(increaseAdaptiveDnsTimeoutMs(MAX_ADAPTIVE_TIMEOUT_MS), MAX_ADAPTIVE_TIMEOUT_MS);
});

test('only transient transport failures are retried and retry delays include bounded jitter', () => {
  assert.equal(isRetryableDnsFailure({ responded: false, errorCode: 'TIMEOUT' }), true);
  assert.equal(isRetryableDnsFailure({ responded: false, errorCode: 'ECONNRESET' }), true);
  assert.equal(isRetryableDnsFailure({ responded: true, errorCode: 'RCODE_2', rcode: 2 }), false);
  assert.equal(isRetryableDnsFailure({ responded: false, errorCode: 'QUESTION_MISMATCH' }), false);
  assert.equal(isRetryableDnsFailure({ responded: false, errorCode: 'EACCES' }), false);
  assert.equal(MAX_TRANSIENT_RETRIES, 2);
  assert.equal(getDnsRetryDelayMs(1, () => 0), 48);
  assert.equal(getDnsRetryDelayMs(2, () => 1), 144);
});

test('cache-miss labels are unique, bounded, and remain inside the requested zone', () => {
  const first = createCacheMissDomain('Example.COM.', 'abcdef001122');
  const second = createCacheMissDomain('example.com', 'abcdef001123');
  assert.equal(first, 'dnspulse-abcdef001122.example.com');
  assert.notEqual(first, second);
  assert.ok(first.length <= 253);
  assert.equal(createCacheMissDomain(`${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(57)}`, 'abcdef'), null);
});

test('route discovery distinguishes known missing routes from unavailable route data', () => {
  assert.deepEqual(getRouteFamilyAvailability({ routes: { ipv4: [], ipv6: [] } }), {
    detected: true,
    ipv4: false,
    ipv6: false,
  });
  const routeAvailability = getRouteFamilyAvailability({ routes: { ipv4: [{}], ipv6: [] } });
  assert.deepEqual(routeAvailability, { detected: true, ipv4: true, ipv6: false });
  assert.equal(isFamilyRouteAvailable(routeAvailability, 4), true);
  assert.equal(isFamilyRouteAvailable(routeAvailability, 6), false);
  assert.equal(getRouteFamilyAvailability({ routes: {} }), null);
  assert.equal(isFamilyRouteAvailable(null, 4), null);
});

test('DNS probe rate limiter spaces requests, including concurrent callers', async () => {
  let now = 1000;
  const waits = [];
  const limiter = createDnsQueryRateLimiter({
    intervalMs: 25,
    now: () => now,
    sleep: async (milliseconds) => {
      waits.push(milliseconds);
      now += milliseconds;
    },
  });

  await Promise.all([limiter(), limiter(), limiter(), limiter()]);
  assert.deepEqual(waits, [25, 25, 25]);
  assert.equal(now, 1075);
});

test('adaptive server concurrency backs off on high reply latency but not isolated resolver timeouts', () => {
  const timeout = [{ dns: { tested: true, responded: false, ms: null } }];
  const stable = [
    { dns: { tested: true, responded: true, ms: 20 } },
    { dns: { tested: true, responded: true, ms: 30 } },
  ];
  const slow = [{ dns: { tested: true, responded: true, ms: 950 } }];
  const slowWithTimeout = [...timeout, ...slow];
  const partialIndependent = [{
    dns: {
      tested: true,
      responded: true,
      ms: 20,
      transportMode: 'independent',
      transportChecks: {
        udp: { tested: true, responded: true, ms: 20 },
        tcp: { tested: true, responded: false, errorCode: 'TCP_CONNECT_TIMEOUT' },
      },
    },
  }];
  const retried = [{ dns: { tested: true, responded: true, retryCount: 1, ms: 20 } }];
  const skipped = [{ dns: { tested: true, skipped: true, responded: false, ms: null } }];

  assert.equal(nextAdaptiveConcurrency(8, 16, timeout, 1000), 8);
  assert.equal(nextAdaptiveConcurrency(8, 16, stable, 1000), 9);
  assert.equal(nextAdaptiveConcurrency(8, 16, slow, 1000), 4);
  assert.equal(nextAdaptiveConcurrency(8, 16, slowWithTimeout, 1000), 4);
  assert.equal(nextAdaptiveConcurrency(8, 16, partialIndependent, 1000), 8);
  assert.equal(nextAdaptiveConcurrency(8, 16, retried, 1000), 8);
  assert.equal(nextAdaptiveConcurrency(8, 16, skipped, 1000), 8);
  assert.equal(nextAdaptiveConcurrency(16, 16, stable, 1000), 16);
});

test('resolver path reports a possible shared upstream without claiming interception', () => {
  const shared = summarizeResolverPath([
    { address: '1.1.1.1', role: 'reference', resolverIdentity: { identityAddresses: ['198.51.100.7'] } },
    { address: '8.8.8.8', role: 'system', resolverIdentity: { identityAddresses: ['198.51.100.7'] } },
  ]);
  assert.equal(shared.status, 'shared-upstream');
  assert.equal(shared.possibleInterception, true);
  assert.equal(shared.sharedIdentities.length, 1);

  const distinct = summarizeResolverPath([
    { address: '1.1.1.1', resolverIdentity: { identityAddresses: ['198.51.100.7'] } },
    { address: '8.8.8.8', resolverIdentity: { identityAddresses: ['198.51.100.8'] } },
  ]);
  assert.equal(distinct.status, 'distinct-upstream');
  assert.equal(distinct.possibleInterception, false);
  assert.equal(summarizeResolverPath([]).status, 'unavailable');
});
