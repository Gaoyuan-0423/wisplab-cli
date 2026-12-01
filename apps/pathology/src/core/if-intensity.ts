import type { RawIntensityImage } from './image/intensity-decode.ts';
export { decodeIntensityImage, type RawIntensityImage } from './image/intensity-decode.ts';

export type IntensityChannel = 0 | 1 | 2;
export interface IntensityRect { x: number; y: number; width: number; height: number }
export interface MeasureIntensityOptions {
  channel?: IntensityChannel;
  background?: IntensityRect[];
  /** Reviewed count for this field. A measured zero yields no normalized result. */
  nucleiCount?: number;
}

function checkChannel(image: RawIntensityImage, channel: IntensityChannel) {
  if (!Number.isInteger(channel) || channel < 0 || channel >= image.channels) throw new Error('Channel is absent from this raw image');
}

export function assertMatchingIntensityFields(target: RawIntensityImage, paired: RawIntensityImage): void {
  if (target.width !== paired.width || target.height !== paired.height) throw new Error('Paired images must have identical original dimensions');
}

function checkRect(rect: IntensityRect, image: RawIntensityImage) {
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isSafeInteger) ||
      rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 ||
      rect.x + rect.width > image.width || rect.y + rect.height > image.height) {
    throw new Error('Background rectangles must lie within the original pixel grid');
  }
}

export function measureIntensity(image: RawIntensityImage, options: MeasureIntensityOptions = {}) {
  const { channel = 0, background = [], nucleiCount } = options;
  checkChannel(image, channel);
  if (nucleiCount !== undefined && (!Number.isSafeInteger(nucleiCount) || nucleiCount < 0)) {
    throw new Error('Reviewed nucleus count must be a nonnegative integer');
  }
  const pixelCount = image.width * image.height, max = 2 ** image.bitDepth - 1;
  let integrated = 0, saturatedPixels = 0;
  for (let i = channel; i < image.data.length; i += image.channels) {
    const value = image.data[i];
    integrated += value;
    if (value === max) saturatedPixels++;
  }

  // Overlapping rectangles contribute once to the background mean.
  let backgroundPixels = 0, backgroundSum = 0;
  if (background.length) {
    const seen = new Uint8Array(pixelCount);
    for (const rect of background) {
      checkRect(rect, image);
      for (let y = rect.y; y < rect.y + rect.height; y++) {
        let pixel = y * image.width + rect.x;
        for (let x = 0; x < rect.width; x++, pixel++) {
          if (seen[pixel]) continue;
          seen[pixel] = 1;
          backgroundPixels++;
          backgroundSum += image.data[pixel * image.channels + channel];
        }
      }
    }
  }
  const backgroundMean = backgroundPixels ? backgroundSum / backgroundPixels : null;
  const mean = integrated / pixelCount;
  const correctedIntegrated = integrated - pixelCount * (backgroundMean ?? 0);
  return {
    pixelCount, mean, integrated, backgroundPixels, backgroundMean,
    correctedMean: mean - (backgroundMean ?? 0), correctedIntegrated,
    saturatedPixels, saturationFraction: saturatedPixels / pixelCount,
    nucleiCount: nucleiCount ?? null, perNucleus: nucleiCount ? correctedIntegrated / nucleiCount : null,
  };
}

/** Display-only fixed full-scale mapping. Output pixel coordinates coincide with the raw plane. */
export function makeIntensityPreview(image: RawIntensityImage, channel?: IntensityChannel): Uint8ClampedArray<ArrayBuffer> {
  if (channel !== undefined) checkChannel(image, channel);
  const length = image.width * image.height, scale = image.bitDepth === 16 ? 257 : 1;
  const rgba = new Uint8ClampedArray(4 * length);
  for (let p = 0; p < length; p++) {
    for (let c = 0; c < 3; c++) {
      const source = channel ?? (image.channels === 1 ? 0 : c);
      rgba[4*p + c] = Math.round(image.data[image.channels*p + source] / scale);
    }
    rgba[4*p + 3] = 255;
  }
  return rgba;
}

export interface NucleiSegmentationOptions {
  channel?: IntensityChannel;
  /** Raw-unit inclusive background cutoff. Foreground is strictly greater. */
  threshold?: number;
  minArea?: number;
  maxArea?: number;
}
export interface IntensityNucleus {
  id: number;
  area: number;
  centroidX: number;
  centroidY: number;
  bounds: IntensityRect;
}

/** Full-depth Otsu; a uniform plane alone contains no separable foreground. */
function otsu(image: RawIntensityImage, channel: IntensityChannel) {
  const hist = new Uint32Array(2 ** image.bitDepth);
  const total = image.width * image.height;
  let sum = 0;
  for (let p = channel; p < image.data.length; p += image.channels) {
    const value = image.data[p];
    hist[value]++;
    sum += value;
  }
  let threshold = hist.findIndex(n => n > 0), best = -1, lowCount = 0, lowSum = 0;
  for (let i = threshold; i < hist.length; i++) {
    if (!hist[i]) continue;
    lowCount += hist[i];
    if (lowCount === total) break;
    lowSum += i * hist[i];
    const highCount = total - lowCount;
    const delta = lowSum / lowCount - (sum - lowSum) / highCount;
    const score = lowCount * highCount * delta * delta;
    if (score > best) { best = score; threshold = i; }
  }
  return threshold;
}

/** Full-plane connected components, 8-neighbour, including edge objects.
 * Touching nuclei can merge: return every accepted object's outline (mask) and bounds for review. */
export function segmentIntensityNuclei(image: RawIntensityImage, options: NucleiSegmentationOptions = {}) {
  const { channel = 0, minArea = 1, maxArea = Number.MAX_SAFE_INTEGER } = options;
  checkChannel(image, channel);
  if (!Number.isSafeInteger(minArea) || !Number.isSafeInteger(maxArea) || minArea < 1 || maxArea < minArea) {
    throw new Error('Invalid nucleus area bounds (in original pixels)');
  }
  const threshold = options.threshold ?? otsu(image, channel);
  if (!Number.isFinite(threshold) || threshold < 0 || threshold >= 2 ** image.bitDepth) throw new Error('Threshold is outside the raw intensity range');
  const { width, height } = image, size = width * height;
  const mask = new Uint8Array(size);
  // State 2 = foreground awaiting assignment; 3 = current component; 0/1 = final mask.
  for (let p = 0; p < size; p++) if (image.data[p*image.channels + channel] > threshold) mask[p] = 2;
  const objects: IntensityNucleus[] = [];
  let queue = new Uint32Array(Math.min(1024, size));
  for (let p = 0; p < size; p++) {
    if (mask[p] !== 2) continue;
    queue[0] = p;
    mask[p] = 3;
    let area = 1, sx = 0, sy = 0, xmin = width, xmax = -1, ymin = height, ymax = -1;
    for (let head = 0; head < area; head++) {
      const current = queue[head], x = current % width, y = Math.floor(current / width);
      sx += x; sy += y;
      xmin = Math.min(xmin,x); xmax = Math.max(xmax,x); ymin = Math.min(ymin,y); ymax = Math.max(ymax,y);
      for (let yy = Math.max(0, y-1); yy <= Math.min(height-1, y+1); yy++) {
        for (let xx = Math.max(0, x-1); xx <= Math.min(width-1, x+1); xx++) {
          const next = yy * width + xx;
          if (mask[next] !== 2) continue;
          mask[next] = 3;
          if (queue.length === area) {
            const larger = new Uint32Array(Math.min(size, 2 * area));
            larger.set(queue);
            queue = larger;
          }
          queue[area++] = next;
        }
      }
    }
    const accepted = area >= minArea && area <= maxArea;
    for (let i = 0; i < area; i++) mask[queue[i]] = accepted ? 1 : 0;
    if (accepted && objects.length >= 100_000) throw new Error('Over 100,000 nuclear objects; review the threshold and minimum area');
    if (accepted) objects.push({
      id: objects.length + 1, area, centroidX: sx / area, centroidY: sy / area,
      bounds: { x: xmin, y: ymin, width: xmax - xmin + 1, height: ymax - ymin + 1 },
    });
  }
  return { count: objects.length, threshold, mask, objects };
}
