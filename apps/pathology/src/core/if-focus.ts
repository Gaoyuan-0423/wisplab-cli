import type { RawIntensityImage } from './image/intensity-decode.ts';
import type { IfExperimentField } from './if-experiment.ts';

type FocusMeasurement = {
  focusVariance: number | null;
  focusSharpness: number | null;
};
const cache = new WeakMap<RawIntensityImage, Map<number, FocusMeasurement>>();

/** Measure the chosen full-depth plane. Normalized variance follows CellProfiler's
 * FocusScore on a 0–1 image. Spatial sharpness divides the mean squared
 * horizontal/vertical neighbour difference by the variance to remove gain dependence. */
export function measureIfFocus(image: RawIntensityImage, channel: number): FocusMeasurement {
  if (!Number.isInteger(channel) || channel < 0 || channel >= image.channels) throw Error('Invalid focus channel');
  let byChannel = cache.get(image);
  if (!byChannel) { byChannel = new Map(); cache.set(image, byChannel); }
  const cached = byChannel.get(channel);
  if (cached) return cached;
  const { width, height, data, channels, bitDepth } = image;
  const max = 2 ** bitDepth - 1, count = width * height;
  let sum = 0, squares = 0, gradients = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels + channel, value = data[i];
      sum += value;
      squares += value * value;
      if (x) gradients += (value - data[i - channels]) ** 2;
      if (y) gradients += (value - data[i - width * channels]) ** 2;
    }
  }
  const mean = sum / count;
  const variance = Math.max(0, squares / count - mean * mean);
  const pairs = (width - 1) * height + width * (height - 1);
  // Conservative low-information guard. A dark or almost flat field does not
  // provide enough structure for a spatial focus comparison.
  const usable = width >= 8 && height >= 8 && mean > max / 1000 && Math.sqrt(variance) >= Math.max(1, max / 1000);
  const result = { focusVariance: usable ? variance / (max * mean) : null,
    focusSharpness: usable ? gradients / (pairs * variance) : null };
  byChannel.set(channel, result);
  return result;
}

export type FocusStatus = 'low-information' | 'no-batch' | 'few-fields' | 'low-relative-score' | 'within-comparison';
/** The user defines a series of comparable acquisitions (target, optics, exposure).
 * Further restrict comparisons to the same digital plane, size, calibration and depth. */
export function withIfFocusComparisons(fields: IfExperimentField[]): IfExperimentField[] {
  const keyFor = (row: IfExperimentField) => {
    const d = row.details;
    return JSON.stringify([String(d?.focusBatch ?? '').trim(), d?.targetChannel, d?.sourceChannels, d?.bitDepth, d?.width, d?.height, d?.micronsPerPixel]);
  };
  const sets = new Map<string, Map<string, number>>();
  for (const row of fields) {
    const d = row.details;
    if (!d?.focusBatch || typeof d.focusSharpness !== 'number' || !Number.isFinite(d.focusSharpness)) continue;
    const key = keyFor(row);
    const group = sets.get(key) ?? new Map();
    group.set(String(d.targetSha256 ?? row.source), d.focusSharpness);
    sets.set(key, group);
  }
  // Sort each series once. Leaving out the current source shifts at most one
  // middle index, so editing a batch with thousands of fields stays responsive.
  const sorted = new Map([...sets].map(([key, scores]) => {
    const entries = [...scores].sort((a,b) => a[1] - b[1]);
    return [key, {values: entries.map(([, score]) => score), positions: new Map(entries.map(([id], i) => [id, i]))}];
  }));
  return fields.map(row => {
    const d = row.details;
    if (!d || !Object.hasOwn(d, 'focusSharpness')) return row;
    const group = sorted.get(keyFor(row));
    const position = group?.positions.get(String(d.targetSha256 ?? row.source));
    const n = (group?.values.length ?? 0) - (position === undefined ? 0 : 1);
    let median: number | null = null;
    if (group && n >= 2) {
      const at = (i: number) => group.values[position !== undefined && i >= position ? i + 1 : i];
      median = (at(Math.floor((n-1)/2)) + at(Math.floor(n/2))) / 2;
    }
    let status: FocusStatus;
    if (typeof d.focusSharpness !== 'number') status = 'low-information';
    else if (!String(d.focusBatch ?? '').trim()) status = 'no-batch';
    else if (median === null || median <= 0) status = 'few-fields';
    else status = d.focusSharpness < median / 2 ? 'low-relative-score' : 'within-comparison';
    return { ...row, details: { ...d, focusStatus: status, focusPeerCount: n, focusPeerMedian: median } };
  });
}
