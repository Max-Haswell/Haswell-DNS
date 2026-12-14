'use strict';

function sortedNumbers(values) {
  return values.filter(Number.isFinite).slice().sort((left, right) => left - right);
}

function quantile(values, probability) {
  const sorted = sortedNumbers(values);
  if (!sorted.length) return null;
  const bounded = Math.max(0, Math.min(1, Number(probability) || 0));
  const position = (sorted.length - 1) * bounded;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  const fraction = position - lower;
  return sorted[lower] + ((sorted[upper] - sorted[lower]) * fraction);
}

function median(values) {
  return quantile(values, 0.5);
}

function confidenceInterval95(values) {
  const samples = sortedNumbers(values);
  if (samples.length < 2) return null;
  const mean = samples.reduce((total, value) => total + value, 0) / samples.length;
  const variance = samples.reduce((total, value) => total + ((value - mean) ** 2), 0) / (samples.length - 1);
  const margin = 1.96 * Math.sqrt(variance / samples.length);
  return { low: Math.max(0, mean - margin), high: mean + margin, n: samples.length, method: 'normal-approximation' };
}

module.exports = { confidenceInterval95, median, quantile };
