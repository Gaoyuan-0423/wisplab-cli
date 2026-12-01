import { describe, expect, it } from 'vitest';
import { calibrateStainControl, controlThresholdFromChannel, needsControlRecalibration } from './calibrate';
import { DEFAULT_THRESHOLD, getStainProfile, type Vec3 } from '../types';
import { buildStainMatrix, extractStainChannel } from '../image/color';

function channelFrom(values: number[]): Float32Array {
  return Float32Array.from(values);
}

describe('controlThresholdFromChannel', () => {
  // 三档分布：400×0, 450×40, 150×90（共 1000）；fp 测试值均在 [0, 0.2] 钳制范围内
  const channel = channelFrom([
    ...Array.from({ length: 400 }, () => 0),
    ...Array.from({ length: 450 }, () => 40),
    ...Array.from({ length: 150 }, () => 90),
  ]);

  it('阈值按 (1−fp) 下秩分位取 bin，假阳率不超约限', () => {
    expect(controlThresholdFromChannel(channel, 0.05)).toBe(90); // >90 比例 0
    expect(controlThresholdFromChannel(channel, 0.15)).toBe(40); // >40 比例 0.15
  });

  it('fp 越大阈值越低', () => {
    const channel = channelFrom([
      ...Array.from({ length: 900 }, () => 5),
      ...Array.from({ length: 100 }, (_, i) => 30 + i), // 30..129
    ]);
    const strict = controlThresholdFromChannel(channel, 0.001);
    const loose = controlThresholdFromChannel(channel, 0.1);
    expect(loose).toBeLessThan(strict);
  });

  it('全零对照片返回 0', () => {
    expect(controlThresholdFromChannel(channelFrom([0, 0, 0]), 0.001)).toBe(0);
  });

  it('非法 fp 被钳制到 [0, 0.2]', () => {
    const channel = channelFrom([0, 50]);
    expect(controlThresholdFromChannel(channel, 5)).toBe(controlThresholdFromChannel(channel, 0.2));
    expect(controlThresholdFromChannel(channel, -1)).toBe(controlThresholdFromChannel(channel, 0));
  });
});



describe('profile-specific control calibration', () => {
  const data = Uint8ClampedArray.from(Array.from({length: 24}, (_, i) => [70 + 2*i, 80 + 3*i, 100 - 3*i, 255]).flat());
  const pixels = {data, width: 6, height: 4};
  const params = { backgroundPercentile: 25, controlFalsePositiveRate: 0.1 };
  const custom: [Vec3, Vec3] = [[0, 1, 0], [1, 0, 0]];
  const degenerate: [Vec3, Vec3] = [[1, 0, 0], [1, 0, 0]];
  function independent(vectors: [Vec3, Vec3]) {
    const bins = Array.from(extractStainChannel(pixels, buildStainMatrix(...vectors), 1)).sort((a,b) => a-b);
    const background = Math.min(255, Math.round(bins[5]));
    return Math.min(255, Math.max(0, Math.round(bins[21] - background)));
  }
  it('uses the selected stain vectors and same background removal on controls as on the specimen', () => {
    for (const profile of ['h_dab', 'h_eosin', 'masson'] as const) {
      const expected = independent(getStainProfile(profile).stains!);
      expect(calibrateStainControl(pixels, profile, null, params)).toBe(expected);
      expect(calibrateStainControl(pixels, profile, degenerate, params)).toBe(expected);
      expect(calibrateStainControl(pixels, profile, custom, params)).toBe(independent(custom));
    }
    expect(independent(custom)).not.toBe(independent(getStainProfile('h_dab').stains!));
  });
  it('recognizes old control thresholds computed on a different stain basis', () => {
    const old = {...DEFAULT_THRESHOLD, controlThreshold: 40};
    expect(needsControlRecalibration('h_dab', null, old)).toBe(false);
    expect(needsControlRecalibration('h_dab', custom, old)).toBe(true);
    expect(needsControlRecalibration('masson', null, old)).toBe(true);
    expect(needsControlRecalibration('masson', null, {...old, controlProfileId: 'masson'})).toBe(false);
  });
});
