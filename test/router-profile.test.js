'use strict';

const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractSoapValue,
  isPrivateRouterAddress,
  normalizeRouterHost,
  parseRouterWanResponse,
  queryRouterWanProfile,
  resolvePrivateRouterHost,
} = require('../lib/router-profile');

const WAN_XML = `<?xml version="1.0"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:u="urn:dslforum-org:service:WANCommonInterfaceConfig:1">
  <s:Body><u:GetCommonLinkPropertiesResponse>
    <NewWANAccessType>Fiber</NewWANAccessType>
    <NewWANAccessProvider>Example &amp; Co</NewWANAccessProvider>
    <NewLayer1DownstreamMaxBitRate>1000000000</NewLayer1DownstreamMaxBitRate>
    <NewLayer1UpstreamMaxBitRate>100000000</NewLayer1UpstreamMaxBitRate>
  </u:GetCommonLinkPropertiesResponse></s:Body>
</s:Envelope>`;

function fakeRequest(responseBody, responseStatus = 200) {
  const observed = {};
  const requestImpl = (options, callback) => {
    Object.assign(observed, options);
    const request = new EventEmitter();
    request.setTimeout = () => {};
    request.destroy = () => {};
    request.end = (body) => {
      observed.body = body;
      queueMicrotask(() => {
        const response = Readable.from([responseBody]);
        response.statusCode = responseStatus;
        callback(response);
      });
    };
    return request;
  };
  return { observed, requestImpl };
}

test('router API host validation only accepts local/private IPs and valid local host names', async () => {
  assert.equal(normalizeRouterHost('192.168.1.1'), '192.168.1.1');
  assert.equal(normalizeRouterHost('fritz.box'), 'fritz.box');
  assert.equal(isPrivateRouterAddress('10.0.0.1'), true);
  assert.equal(isPrivateRouterAddress('172.31.255.255'), true);
  assert.equal(isPrivateRouterAddress('192.168.1.1'), true);
  assert.equal(isPrivateRouterAddress('fd00::1'), true);
  assert.equal(isPrivateRouterAddress('fe80::1'), true);
  assert.equal(isPrivateRouterAddress('::1'), false);
  assert.equal(isPrivateRouterAddress('127.0.0.1'), false);
  assert.equal(isPrivateRouterAddress('8.8.8.8'), false);
  assert.throws(() => normalizeRouterHost('http://192.168.1.1/'), /INVALID_ROUTER_HOST/);
  assert.throws(() => normalizeRouterHost('8.8.8.8'), /ROUTER_HOST_MUST_BE_LOCAL/);
  assert.equal(normalizeRouterHost('localhost'), 'localhost');
  await assert.rejects(resolvePrivateRouterHost('localhost', async () => [
    { address: '127.0.0.1', family: 4 },
  ]), /ROUTER_HOST_MUST_BE_LOCAL/);
});

test('router host resolution pins requests to private resolved addresses and rejects mixed public DNS answers', async () => {
  const resolved = await resolvePrivateRouterHost('router.local', async (host, options) => {
    assert.equal(host, 'router.local');
    assert.deepEqual(options, { all: true, verbatim: true });
    return [{ address: '192.168.1.1', family: 4 }];
  });
  assert.deepEqual(resolved, [{ address: '192.168.1.1', family: 4 }]);
  await assert.rejects(resolvePrivateRouterHost('router.example', async () => [
    { address: '192.168.1.1', family: 4 },
    { address: '203.0.113.10', family: 4 },
  ]), /ROUTER_HOST_MUST_BE_LOCAL/);
  await assert.rejects(resolvePrivateRouterHost('router.local', async () => { throw new Error('no local name'); }), /ROUTER_HOST_LOOKUP_FAILED/);
  await assert.rejects(resolvePrivateRouterHost('router.local', () => new Promise(() => {}), { lookupTimeoutMs: 5 }), /ROUTER_HOST_LOOKUP_FAILED/);
});

test('TR-064 SOAP response parsing extracts only bounded device-reported values', () => {
  assert.equal(extractSoapValue(WAN_XML, 'NewWANAccessType'), 'Fiber');
  assert.deepEqual(parseRouterWanResponse(WAN_XML), {
    wanAccessType: 'Fiber',
    accessProvider: 'Example & Co',
    maxBitRateDown: 1_000_000_000,
    maxBitRateUp: 100_000_000,
    source: 'TR-064 WANCommonInterfaceConfig',
    confidence: 'device-reported',
  });
  assert.throws(() => parseRouterWanResponse('<s:Fault><faultstring>Denied</faultstring></s:Fault>'), /ROUTER_API_FAULT/);
  assert.throws(() => parseRouterWanResponse('<root/>'), /ROUTER_API_UNSUPPORTED/);
  assert.throws(() => parseRouterWanResponse(`<!DOCTYPE x [<!ENTITY foo SYSTEM "file:///etc/passwd">]>${WAN_XML}`), /ROUTER_API_UNSUPPORTED/);
  assert.throws(() => parseRouterWanResponse('x'.repeat(70_000)), /INVALID_ROUTER_RESPONSE/);
});

test('authorized TR-064 query pins the host, sends one read-only SOAP action, and never returns credentials', async () => {
  const { observed, requestImpl } = fakeRequest(WAN_XML);
  const result = await queryRouterWanProfile({
    host: 'router.local', protocol: 'http', port: 49000, username: 'admin', password: 'secret',
  }, {
    lookup: async () => [{ address: '192.168.1.1', family: 4 }],
    requestImpl,
  });
  assert.equal(observed.hostname, '192.168.1.1');
  assert.equal(observed.path, '/upnp/control/WANCommonIFC1');
  assert.equal(observed.headers.SOAPAction, '"urn:dslforum-org:service:WANCommonInterfaceConfig:1#GetCommonLinkProperties"');
  assert.equal(observed.headers.Authorization, `Basic ${Buffer.from('admin:secret').toString('base64')}`);
  assert.match(observed.body, /GetCommonLinkProperties/);
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal(result.wanAccessType, 'Fiber');
});

test('TR-064 query requires explicit credentials and blocks redirects', async () => {
  await assert.rejects(queryRouterWanProfile({ host: '192.168.1.1' }), /ROUTER_AUTH_REQUIRED/);
  const { requestImpl } = fakeRequest('', 302);
  await assert.rejects(queryRouterWanProfile({
    host: '192.168.1.1', username: 'admin', password: 'secret',
  }, { requestImpl }), /ROUTER_REDIRECT_BLOCKED/);
});
