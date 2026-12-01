import { assertMatchingIntensityFields, measureIntensity, segmentIntensityNuclei, type IntensityRect, type RawIntensityImage } from './if-intensity.ts';
import { measureIfFocus } from './if-focus.ts';
import type { IfExperimentField } from './if-experiment.ts';

export type IfChannel = 0 | 1 | 2;
export type IfField<T> = {
  id: string; fieldId: string; group: string; sample: string; well: string;
  file: T; channel: IfChannel; background: IntensityRect[];
  nuclearFile: T | null; nuclearMode: 'none' | 'manual' | 'channel' | 'file';
  nuclearChannel: IfChannel; manualCount: number | null; threshold: number | null;
  focusBatch?: string; focusReview?: 'clear' | 'suspect';
  minArea: number; countReviewed: boolean; mpp: number | null;
};
export type IfSource = { name: string; sha256: string; image: RawIntensityImage };

export function newIfField<T>(file: T, fieldId: string, channel: IfChannel, id: string): IfField<T> {
  return { id, fieldId, group: '', sample: '', well: '', file, channel, background: [], nuclearFile: null,
    nuclearMode: 'none', nuclearChannel: 2, manualCount: null, threshold: null, minArea: 1, countReviewed: false, mpp: null };
}

export function measureIfField<T>(field: IfField<T>, target: IfSource, paired?: IfSource) {
  const nuclear = field.nuclearMode === 'channel' ? target : field.nuclearMode === 'file' ? paired : undefined;
  if (field.nuclearMode === 'file' && !paired) throw Error('请选择同视野核染原图 / Select the matching nuclear image');
  if (nuclear) {
    assertMatchingIntensityFields(target.image, nuclear.image);
    if (target.sha256 === nuclear.sha256 && field.channel === field.nuclearChannel)
      throw Error('目标与核染须选择不同通道 / Select distinct target and nuclear channels');
  }
  const segmentation = nuclear ? segmentIntensityNuclei(nuclear.image, {
    channel: field.nuclearChannel, threshold: field.threshold ?? undefined, minArea: field.minArea,
  }) : null;
  const count = field.nuclearMode === 'manual' ? field.manualCount
    : segmentation && field.countReviewed ? segmentation.count : null;
  const m = measureIntensity(target.image, { channel: field.channel, background: field.background, nucleiCount: count ?? undefined });
  const hasBg = field.background.length > 0;
  const row: IfExperimentField = {
    fieldId: field.fieldId, group: field.group, sample: field.sample, well: field.well, source: target.name,
    values: { rawMean: m.mean, rawIntegrated: m.integrated, correctedMean: hasBg ? m.correctedMean : null,
      correctedIntegrated: hasBg ? m.correctedIntegrated : null, rawPerNucleus: count && count > 0 ? m.integrated / count : null,
      perNucleus: hasBg && count && count > 0 ? m.correctedIntegrated / count : null },
    details: { targetSha256: target.sha256, bitDepth: target.image.bitDepth, targetChannel: field.channel,
      focusBatch: field.focusBatch?.trim() ?? '', focusReview: field.focusReview ?? null, sourceChannels: target.image.channels,
      ...measureIfFocus(target.image, field.channel), width: target.image.width, height: target.image.height, pixelCount: m.pixelCount,
      backgroundRects: JSON.stringify(field.background), backgroundPixels: m.backgroundPixels, backgroundMean: m.backgroundMean,
      saturatedPixels: m.saturatedPixels, saturationFraction: m.saturationFraction, nucleiCount: count,
      nuclearMode: field.nuclearMode, nuclearSource: nuclear?.name ?? null, nuclearSha256: nuclear?.sha256 ?? null,
      nuclearChannel: nuclear ? field.nuclearChannel : null, nucleusThreshold: segmentation?.threshold ?? null,
      nucleusMinAreaPx: nuclear ? field.minArea : null, candidateCount: segmentation?.count ?? null,
      countReviewed: segmentation ? field.countReviewed : null, micronsPerPixel: field.mpp },
  };
  return { row, segmentation, nuclear, measurement: m };
}
