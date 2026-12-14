'use strict';

const GITHUB_RELEASES_API_URL = 'https://api.github.com/repos/Max-Haswell/Haswell-DNS/releases/latest';
const RELEASES_PAGE_URL = 'https://github.com/Max-Haswell/Haswell-DNS/releases';
const UPDATE_CHECK_TIMEOUT_MS = 8000;

function parseVersion(value) {
  const text = String(value ?? '').trim().replace(/^v/i, '');
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(text);
  if (!match) throw new Error('The version must use the stable major.minor.patch format.');
  const parts = match.slice(1).map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error('The version contains an unsafe numeric component.');
  return { text, parts };
}

function compareVersions(leftVersion, rightVersion) {
  const left = parseVersion(leftVersion).parts;
  const right = parseVersion(rightVersion).parts;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] > right[index]) return 1;
    if (left[index] < right[index]) return -1;
  }
  return 0;
}

async function checkForUpdates(currentVersion, options = {}) {
  const current = parseVersion(currentVersion);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const requestedTimeoutMs = Number(options.timeoutMs);
  const timeoutMs = Number.isFinite(requestedTimeoutMs) && requestedTimeoutMs > 0
    ? Math.min(requestedTimeoutMs, 60_000)
    : UPDATE_CHECK_TIMEOUT_MS;
  if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable in this runtime.');

  const controller = new AbortController();
  let timeoutId;
  const timeout = new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error('GitHub release check timed out.'));
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      Promise.resolve().then(() => fetchImpl(GITHUB_RELEASES_API_URL, {
        method: 'GET',
        redirect: 'error',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `DNS-Pulse/${current.text}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: controller.signal,
      })),
      timeout,
    ]);
    if (!response || response.ok !== true) {
      const status = Number(response?.status) || 0;
      throw new Error(`GitHub release check returned HTTP ${status || 'unknown'}.`);
    }

    const release = await Promise.race([response.json(), timeout]);
    if (release?.draft !== false || release?.prerelease !== false) {
      throw new Error('GitHub did not return a published stable release.');
    }
    const latest = parseVersion(release?.tag_name);
    return {
      currentVersion: current.text,
      latestVersion: latest.text,
      updateAvailable: compareVersions(latest.text, current.text) > 0,
      releaseUrl: `${RELEASES_PAGE_URL}/tag/v${latest.text}`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

module.exports = {
  GITHUB_RELEASES_API_URL,
  RELEASES_PAGE_URL,
  UPDATE_CHECK_TIMEOUT_MS,
  checkForUpdates,
  compareVersions,
  parseVersion,
};
