'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  GITHUB_RELEASES_API_URL,
  RELEASES_PAGE_URL,
  checkForUpdates,
  compareVersions,
  parseVersion,
} = require('../desktop/update-check');

function latestRelease(tagName, overrides = {}) {
  return {
    tag_name: tagName,
    draft: false,
    prerelease: false,
    ...overrides,
  };
}

function jsonResponse(payload, overrides = {}) {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
    ...overrides,
  };
}

test('stable version parsing accepts an optional v prefix and rejects prereleases or unsafe values', () => {
  assert.deepEqual(parseVersion('v1.2.3'), { text: '1.2.3', parts: [1, 2, 3] });
  assert.deepEqual(parseVersion('0.0.0'), { text: '0.0.0', parts: [0, 0, 0] });
  for (const version of ['1.2', '1.2.3-beta.1', '01.2.3', '1.2.3.4', '999999999999999999999.0.0', '']) {
    assert.throws(() => parseVersion(version), { name: 'Error' }, version);
  }
});

test('semantic version comparison uses numeric components rather than string ordering', () => {
  assert.equal(compareVersions('1.0.10', '1.0.9'), 1);
  assert.equal(compareVersions('v2.0.0', '1.99.99'), 1);
  assert.equal(compareVersions('1.4.7', '1.4.7'), 0);
  assert.equal(compareVersions('1.4.6', '1.4.7'), -1);
});

test('update check reads the latest stable release and returns an exact GitHub release link', async () => {
  let requestUrl;
  let requestOptions;
  const result = await checkForUpdates('1.0.16', {
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return jsonResponse(latestRelease('v1.0.17'));
    },
  });

  assert.equal(requestUrl, GITHUB_RELEASES_API_URL);
  assert.equal(requestOptions.method, 'GET');
  assert.equal(requestOptions.redirect, 'error');
  assert.equal(requestOptions.headers.Accept, 'application/vnd.github+json');
  assert.equal(requestOptions.headers['User-Agent'], 'DNS-Pulse/1.0.16');
  assert.equal(result.currentVersion, '1.0.16');
  assert.equal(result.latestVersion, '1.0.17');
  assert.equal(result.updateAvailable, true);
  assert.equal(result.releaseUrl, `${RELEASES_PAGE_URL}/tag/v1.0.17`);
});

test('update check reports current when the latest stable release is not newer', async () => {
  const result = await checkForUpdates('1.2.0', {
    fetchImpl: async () => jsonResponse(latestRelease('v1.2.0')),
  });
  assert.equal(result.updateAvailable, false);

  const older = await checkForUpdates('1.2.0', {
    fetchImpl: async () => jsonResponse(latestRelease('1.1.99')),
  });
  assert.equal(older.updateAvailable, false);
});

test('update check rejects HTTP failures, malformed data, drafts, and prereleases', async (t) => {
  await t.test('HTTP status', async () => {
    await assert.rejects(
      checkForUpdates('1.0.0', { fetchImpl: async () => jsonResponse({}, { ok: false, status: 403 }) }),
      /HTTP 403/,
    );
  });
  await t.test('malformed tag', async () => {
    await assert.rejects(
      checkForUpdates('1.0.0', { fetchImpl: async () => jsonResponse(latestRelease('not-a-version')) }),
      /stable major\.minor\.patch/,
    );
  });
  await t.test('draft release', async () => {
    await assert.rejects(
      checkForUpdates('1.0.0', { fetchImpl: async () => jsonResponse(latestRelease('1.1.0', { draft: true })) }),
      /published stable release/,
    );
  });
  await t.test('prerelease', async () => {
    await assert.rejects(
      checkForUpdates('1.0.0', { fetchImpl: async () => jsonResponse(latestRelease('1.1.0-rc.1', { prerelease: true })) }),
      /published stable release/,
    );
  });
});

test('update check aborts a stalled GitHub request after its timeout', async () => {
  let signal;
  await assert.rejects(
    checkForUpdates('1.0.0', {
      timeoutMs: 20,
      fetchImpl: async (_url, options) => {
        signal = options.signal;
        return new Promise(() => {});
      },
    }),
    /timed out/,
  );
  assert.equal(signal.aborted, true);
});
