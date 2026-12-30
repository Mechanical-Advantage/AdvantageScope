// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { LogValueSetAny, LogValueSetNumber } from "./log/LogValueSets";
import { StatisticsRendererCommand_Stats } from "./renderers/StatisticsRenderer";
import { upperBound } from "./util";

export type WeightedSample = { value: number; weight: number };
export type StateStatistics = { state: string; duration: number; entries: number };

/** Collects exact piecewise-constant `(value, duration)` segments over `validRanges`. */
export function collectTimeWeighted(
  data: LogValueSetNumber,
  refData: LogValueSetNumber | undefined,
  validRanges: [number, number][],
  applyReference: (value: number, refValue: number) => number
): WeightedSample[] {
  const result: WeightedSample[] = [];
  if (data.timestamps.length === 0) return result;
  if (refData !== undefined && refData.timestamps.length === 0) return result;

  for (let r = 0; r < validRanges.length; r++) {
    const [rangeStart, rangeEnd] = validRanges[r];
    if (refData === undefined) {
      let i = upperBound(data.timestamps, rangeStart) - 1;
      let t = rangeStart;
      if (i < 0) {
        i = 0;
        t = data.timestamps[0];
      }
      while (t < rangeEnd && i < data.timestamps.length) {
        const nextT = i + 1 < data.timestamps.length ? Math.min(rangeEnd, data.timestamps[i + 1]) : rangeEnd;
        const dt = nextT - t;
        const value = data.values[i];
        if (dt > 0 && Number.isFinite(value)) {
          result.push({ value: value, weight: dt });
        }
        t = nextT;
        i++;
      }
    } else {
      let t = Math.max(rangeStart, data.timestamps[0], refData.timestamps[0]);
      if (t >= rangeEnd) continue;
      let i = upperBound(data.timestamps, t) - 1;
      let j = upperBound(refData.timestamps, t) - 1;
      while (t < rangeEnd) {
        const nextDataT = i + 1 < data.timestamps.length ? data.timestamps[i + 1] : Infinity;
        const nextRefT = j + 1 < refData.timestamps.length ? refData.timestamps[j + 1] : Infinity;
        const nextT = Math.min(rangeEnd, nextDataT, nextRefT);
        const dt = nextT - t;
        if (dt > 0) {
          const value = applyReference(data.values[i], refData.values[j]);
          if (Number.isFinite(value)) {
            result.push({ value: value, weight: dt });
          }
        }
        if (nextDataT <= nextT) i++;
        if (nextRefT <= nextT) j++;
        t = nextT;
      }
    }
  }
  return result;
}

/** Collects unit-weighted `(value, 1)` entries for every recorded sample inside `validRanges`. */
export function collectPerSample(
  data: LogValueSetNumber,
  refData: LogValueSetNumber | undefined,
  validRanges: [number, number][],
  applyReference: (value: number, refValue: number) => number
): WeightedSample[] {
  const result: WeightedSample[] = [];
  if (data.timestamps.length === 0 || validRanges.length === 0) return result;
  if (refData !== undefined && refData.timestamps.length === 0) return result;

  let rangeIndex = 0;
  let refIndex = 0;
  for (let i = 0; i < data.timestamps.length; i++) {
    const t = data.timestamps[i];
    while (rangeIndex < validRanges.length && validRanges[rangeIndex][1] < t) {
      rangeIndex++;
    }
    if (rangeIndex >= validRanges.length) break;
    if (t < validRanges[rangeIndex][0]) continue;

    let value = data.values[i];
    if (refData !== undefined) {
      if (t < refData.timestamps[0]) continue;
      while (refIndex + 1 < refData.timestamps.length && refData.timestamps[refIndex + 1] <= t) {
        refIndex++;
      }
      value = applyReference(value, refData.values[refIndex]);
    }
    if (Number.isFinite(value)) {
      result.push({ value: value, weight: 1 });
    }
  }
  return result;
}

/**
 * Computes the total duration and number of entries for each state over `validRanges`, sorted by
 * duration. A state that is already active when a range starts counts as an entry, but a state that
 * stays active between two ranges is only counted once.
 */
export function computeStateStatistics(data: LogValueSetAny, validRanges: [number, number][]): StateStatistics[] {
  const result = new Map<string, StateStatistics>();
  let lastIndex = -1;
  validRanges.forEach(([rangeStart, rangeEnd]) => {
    for (let i = Math.max(0, upperBound(data.timestamps, rangeStart) - 1); i < data.timestamps.length; i++) {
      const start = Math.max(rangeStart, data.timestamps[i]);
      const end = i + 1 < data.timestamps.length ? Math.min(rangeEnd, data.timestamps[i + 1]) : rangeEnd;
      if (start >= rangeEnd) break;
      if (end <= start) continue;

      const state = String(data.values[i]);
      let stats = result.get(state);
      if (stats === undefined) {
        stats = { state: state, duration: 0, entries: 0 };
        result.set(state, stats);
      }
      stats.duration += end - start;
      if (i !== lastIndex) stats.entries++;
      lastIndex = i;
    }
  });
  return [...result.values()].sort((a, b) => b.duration - a.duration);
}

/**
 * Computes a weighted quantile `p` (in `[0, 1]`) on a value-sorted sample array.
 *
 * Accumulates weights `w_i` in ascending value order and returns the first value `v_i`
 * where cumulative weight `C_i = sum_{j <= i} w_j >= p * W` (with `W = sum w_j`).
 * If `C_i === p * W` exactly and a next sample exists, returns the midpoint `(v_i + v_{i+1}) / 2`,
 * matching standard even-N median/quantile behavior for unit-weighted discrete samples.
 */
export function weightedQuantile(sorted: WeightedSample[], totalWeight: number, p: number): number {
  if (sorted.length === 0 || totalWeight <= 0) return NaN;
  const target = p * totalWeight;
  let cumulative = 0;
  for (let i = 0; i < sorted.length; i++) {
    cumulative += sorted[i].weight;
    if (cumulative >= target) {
      if (cumulative === target && i + 1 < sorted.length) {
        return (sorted[i].value + sorted[i + 1].value) / 2;
      }
      return sorted[i].value;
    }
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Computes all summary, center, spread, and percentile statistics from weighted `(v_k, w_k)` samples
 * with total weight `W = sum(w_k)`.
 *
 * Formulas used:
 * - **Min / Max:** `min(v_k)` and `max(v_k)`.
 * - **Mean:** `mu = (1 / W) * sum(w_k * v_k)`.
 * - **Quadratic Mean (RMS):** `sqrt((1 / W) * sum(w_k * v_k^2))`.
 * - **Geometric Mean:** Over `v_k >= 0` with weight `W_nn = sum(w_k)`: `0` if any `v_k === 0`,
 *   otherwise `exp((1 / W_nn) * sum(w_k * ln(v_k)))` (log-average form to avoid overflow/underflow).
 * - **Harmonic Mean:** Over `v_k > 0` with weight `W_pos = sum(w_k)`: `W_pos / sum(w_k / v_k)`.
 * - **Mode:** Value `v` maximizing total summed weight `sum_{v_k = v} w_k`.
 * - **Standard Deviation:** Using `m2 = sum(w_k * (v_k - mu)^2)`:
 *   - Per-sample (`isDiscreteSample = true`, `w_k = 1`, `N = W`): Bessel-corrected sample std dev `sqrt(m2 / (N - 1))` (`N >= 2`).
 *   - Time-weighted (`isDiscreteSample = false`): continuous-time population std dev `sqrt(m2 / W)`.
 * - **Skewness:** Using `m3 = sum(w_k * (v_k - mu)^3)` and `sigma = standardDeviation`:
 *   - Per-sample (`isDiscreteSample = true`): adjusted Fisher-Pearson sample skewness `(N / ((N - 1)(N - 2))) * (m3 / sigma^3)` (`N >= 3`).
 *   - Time-weighted (`isDiscreteSample = false`): continuous-time third standardized moment `(m3 / W) / sigma^3`.
 * - **Percentiles & Median:** Weighted quantiles via `weightedQuantile` at `p = 0.01..0.99`, with `median = p50`.
 * - **Interquartile Range (IQR):** `p75 - p25`.
 * - **Median Absolute Deviation (MAD):** Weighted median of `(|v_k - median|, w_k)`.
 */
export function computeWeightedStatistics(
  samples: WeightedSample[],
  isDiscreteSample: boolean
): StatisticsRendererCommand_Stats {
  if (samples.length === 0) {
    return {
      count: isDiscreteSample ? 0 : NaN,
      duration: isDiscreteSample ? NaN : 0,
      min: NaN,
      max: NaN,
      mean: NaN,
      median: NaN,
      mode: NaN,
      geometricMean: NaN,
      harmonicMean: NaN,
      quadraticMean: NaN,
      standardDeviation: NaN,
      medianAbsoluteDeviation: NaN,
      interquartileRange: NaN,
      skewness: NaN,
      percentile01: NaN,
      percentile05: NaN,
      percentile10: NaN,
      percentile25: NaN,
      percentile50: NaN,
      percentile75: NaN,
      percentile90: NaN,
      percentile95: NaN,
      percentile99: NaN
    };
  }

  samples.sort((a, b) => a.value - b.value);

  let totalWeight = 0;
  let weightedSum = 0;
  let weightedSumSq = 0;
  let nonNegWeight = 0;
  let nonNegLogSum = 0;
  let hasZero = false;
  let posWeight = 0;
  let posRecipSum = 0;

  let modeValue = samples[0].value;
  let modeWeight = -1;
  let runValue = samples[0].value;
  let runWeight = 0;

  for (let i = 0; i < samples.length; i++) {
    const { value, weight } = samples[i];
    totalWeight += weight;
    weightedSum += weight * value;
    weightedSumSq += weight * value * value;

    if (value >= 0) {
      nonNegWeight += weight;
      if (value === 0) {
        hasZero = true;
      } else {
        nonNegLogSum += weight * Math.log(value);
      }
    }
    if (value > 0) {
      posWeight += weight;
      posRecipSum += weight / value;
    }

    if (value === runValue) {
      runWeight += weight;
    } else {
      if (runWeight > modeWeight) {
        modeWeight = runWeight;
        modeValue = runValue;
      }
      runValue = value;
      runWeight = weight;
    }
  }
  if (runWeight > modeWeight) {
    modeValue = runValue;
  }

  const mean = weightedSum / totalWeight;
  const quadraticMean = Math.sqrt(weightedSumSq / totalWeight);
  const geometricMean = nonNegWeight <= 0 ? NaN : hasZero ? 0 : Math.exp(nonNegLogSum / nonNegWeight);
  const harmonicMean = posWeight <= 0 ? NaN : posWeight / posRecipSum;

  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < samples.length; i++) {
    const diff = samples[i].value - mean;
    const diff2 = diff * diff;
    m2 += samples[i].weight * diff2;
    m3 += samples[i].weight * diff2 * diff;
  }

  let standardDeviation: number;
  let skewness: number;
  if (isDiscreteSample) {
    standardDeviation = totalWeight < 2 ? NaN : Math.sqrt(m2 / (totalWeight - 1));
    skewness =
      totalWeight < 3 || standardDeviation === 0 || isNaN(standardDeviation)
        ? NaN
        : (totalWeight / ((totalWeight - 1) * (totalWeight - 2))) * (m3 / Math.pow(standardDeviation, 3));
  } else {
    standardDeviation = Math.sqrt(m2 / totalWeight);
    skewness = standardDeviation === 0 ? NaN : m3 / totalWeight / Math.pow(standardDeviation, 3);
  }

  const p01 = weightedQuantile(samples, totalWeight, 0.01);
  const p05 = weightedQuantile(samples, totalWeight, 0.05);
  const p10 = weightedQuantile(samples, totalWeight, 0.1);
  const p25 = weightedQuantile(samples, totalWeight, 0.25);
  const p50 = weightedQuantile(samples, totalWeight, 0.5);
  const p75 = weightedQuantile(samples, totalWeight, 0.75);
  const p90 = weightedQuantile(samples, totalWeight, 0.9);
  const p95 = weightedQuantile(samples, totalWeight, 0.95);
  const p99 = weightedQuantile(samples, totalWeight, 0.99);

  const absDeviations: WeightedSample[] = samples.map(({ value, weight }) => ({
    value: Math.abs(value - p50),
    weight: weight
  }));
  absDeviations.sort((a, b) => a.value - b.value);
  const medianAbsoluteDeviation = weightedQuantile(absDeviations, totalWeight, 0.5);

  return {
    count: isDiscreteSample ? totalWeight : NaN,
    duration: isDiscreteSample ? NaN : totalWeight,
    min: samples[0].value,
    max: samples[samples.length - 1].value,
    mean: mean,
    median: p50,
    mode: modeValue,
    geometricMean: geometricMean,
    harmonicMean: harmonicMean,
    quadraticMean: quadraticMean,
    standardDeviation: standardDeviation,
    medianAbsoluteDeviation: medianAbsoluteDeviation,
    interquartileRange: p75 - p25,
    skewness: skewness,
    percentile01: p01,
    percentile05: p05,
    percentile10: p10,
    percentile25: p25,
    percentile50: p50,
    percentile75: p75,
    percentile90: p90,
    percentile95: p95,
    percentile99: p99
  };
}
