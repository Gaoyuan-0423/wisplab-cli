/**
 * 对照片标定：由未染色/阴性对照片扣背景后的目标染色通道分布反推阈值。
 * 阈值 v 满足"对照图中 od > v 的像素比例按设定的假阳率取分位"（即 (1−fp) 下秩分位）。
 * 思路源自 DAB-quant 的对照自动标定（GPL，仅借鉴方法，独立实现）。
 */
import { histogram256, percentileFromHist } from './threshold.ts';
import { extractStainChannel, buildStainMatrix, type RgbaPixels, type Vec3 } from '../image/color.ts';
import { getStainProfile, type StainProfileId, type ThresholdConfig } from '../types.ts';

export function resolveStainMatrix(profileId: StainProfileId, override: [Vec3, Vec3] | null) {
  const preset = getStainProfile(profileId).stains;
  if (!preset) throw new Error('A brightfield stain profile is required.');
  if (override) {
    try { return { matrix: buildStainMatrix(...override), fallback: false }; }
    catch { /* Use the same documented fallback for controls and specimens. */ }
  }
  return { matrix: buildStainMatrix(...preset), fallback: Boolean(override) };
}

/** Earlier versions calibrated controls using the default H-DAB basis for every profile. */
export function needsControlRecalibration(profileId: StainProfileId, override: [Vec3, Vec3] | null, threshold: ThresholdConfig) {
  if (threshold.controlThreshold === null) return false;
  if (threshold.controlProfileId) return threshold.controlProfileId !== profileId;
  return profileId !== 'h_dab' || override !== null;
}

/** The control and specimen must use the same channel, vectors and subtraction policy. */
export function calibrateStainControl(pixels: RgbaPixels, profileId: StainProfileId, override: [Vec3, Vec3] | null,
  threshold: Pick<ThresholdConfig, 'backgroundPercentile' | 'controlFalsePositiveRate'>) {
  const { matrix } = resolveStainMatrix(profileId, override);
  const values = extractStainChannel(pixels, matrix, getStainProfile(profileId).quantifyChannel);
  const background = percentileFromHist(histogram256(values), threshold.backgroundPercentile);
  for (let i = 0; i < values.length; i++) values[i] = Math.max(0, values[i] - background);
  return controlThresholdFromChannel(values, threshold.controlFalsePositiveRate);
}

export function controlThresholdFromChannel(
  channel: Float32Array,
  falsePositiveRate: number,
): number {
  const hist = histogram256(channel);
  let total = 0;
  for (let i = 0; i < 256; i += 1) total += hist[i];
  if (total === 0) return 0;
  const fp = Math.min(0.2, Math.max(0, falsePositiveRate));
  const target = (1 - fp) * total;
  let cum = 0;
  for (let i = 0; i < 256; i += 1) {
    cum += hist[i];
    if (cum >= target) return i;
  }
  return 255;
}
