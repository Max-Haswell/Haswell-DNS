'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const ADVANCED_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'advanced.js'), 'utf8');
const STYLE_SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
const SERVER_SOURCE = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');

test('Domain Lab renders its diagnostic workflows, controls, and responsive cards', () => {
  assert.match(ADVANCED_SOURCE, /data-adv-panel="domain"/);
  for (const action of [
    'domain-audit', 'domain-failover', 'domain-axfr', 'domain-environment',
    'domain-watch-now', 'domain-watch-notifications', 'domain-watch-export', 'domain-export-package',
  ]) assert.match(ADVANCED_SOURCE, new RegExp(`data-action="${action}"`));
  for (const route of [
    '/api/domain-tools/audit', '/api/domain-tools/failover', '/api/domain-tools/axfr',
    '/api/domain-tools/snapshot', '/api/dns-environment',
  ]) assert.ok(ADVANCED_SOURCE.includes(route), `Missing client request for ${route}`);
  assert.match(ADVANCED_SOURCE, /id="domainAxfrConfirmed"/);
  assert.match(ADVANCED_SOURCE, /function resetAxfrConsent\(/);
  assert.match(ADVANCED_SOURCE, /key === 'axfrDomain' && form\[key\] !== previous\) resetAxfrConsent\(\)/);
  assert.match(ADVANCED_SOURCE, /types: \['A', 'AAAA', 'MX', 'NS', 'CAA'\]/);
  assert.match(ADVANCED_SOURCE, /function exportAnonymizedDiagnosticBundle\(/);
  assert.match(STYLE_SOURCE, /\.advanced-domain-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2/);
  assert.match(STYLE_SOURCE, /\.advanced-domain-form, \.advanced-domain-resolver-pair, \.advanced-domain-watch-controls\s*\{\s*grid-template-columns:\s*1fr/);
});

test('Domain Lab translations exist in both Russian and English', () => {
  for (const key of [
    'domainLabTitle', 'domainLabDescription', 'domainLabAxfrConfirm',
    'domainLabExportPackage', 'domainLabSystemResolver', 'domainLabNonPublicAnswers',
  ]) {
    const definitions = ADVANCED_SOURCE.match(new RegExp(`\\b${key}:`, 'g')) || [];
    assert.equal(definitions.length, 2, `${key} should be defined in Russian and English`);
  }
});

test('AXFR API enforces explicit zone-control confirmation before calling the transfer tool', () => {
  const confirmationIndex = SERVER_SOURCE.indexOf("if (body.confirmed !== true) throw badRequest('Подтвердите, что проверяете AXFR только для домена, которым управляете.')");
  const transferIndex = SERVER_SOURCE.indexOf('domainTools.runAxfrCheck(domain)', confirmationIndex);
  assert.notEqual(confirmationIndex, -1);
  assert.ok(transferIndex > confirmationIndex);
  assert.match(ADVANCED_SOURCE, /domainLabAxfrLoading: '[^']*one authoritative server/);
});
