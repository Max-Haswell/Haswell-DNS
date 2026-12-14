'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { confidenceInterval95, median, quantile } = require('../lib/statistics');

test('median returns the middle value for an odd-sized sample', () => {
  assert.equal(median([9, 1, 5]), 5);
});

test('median averages the two middle values for an even-sized sample', () => {
  assert.equal(median([8, 2, 4, 6]), 5);
});

test('median ignores non-finite values without mutating the sample', () => {
  const values = [7, Number.NaN, 3, Number.POSITIVE_INFINITY];
  assert.equal(median(values), 5);
  assert.equal(values[0], 7);
  assert.equal(values[2], 3);
});

test('median returns null when no finite samples are available', () => {
  assert.equal(median([]), null);
  assert.equal(median([Number.NaN, Number.POSITIVE_INFINITY]), null);
});

test('quantiles interpolate finite samples and confidence intervals are bounded', () => {
  assert.ok(Math.abs(quantile([0, 10, 20, 30], 0.1) - 3) < 1e-9);
  assert.ok(Math.abs(quantile([0, 10, 20, 30], 0.9) - 27) < 1e-9);
  const interval = confidenceInterval95([10, 12, 14]);
  assert.ok(Math.abs(interval.low - 9.737) < 0.001);
  assert.ok(Math.abs(interval.high - 14.263) < 0.001);
  assert.equal(interval.n, 3);
  assert.equal(interval.method, 'normal-approximation');
  assert.equal(confidenceInterval95([10]), null);
});
