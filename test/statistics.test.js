'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { median } = require('../lib/statistics');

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
