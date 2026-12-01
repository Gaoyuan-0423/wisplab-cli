import {
  imageRaster,
  measureImageRegion,
  csvCell,
  type BackgroundCorrection,
  type RealImage,
} from "./model";
import {
  measureRegion,
  type LaneMeasurement,
  type LaneRegion,
  type Raster,
  type Signal,
} from "./pixels";
import {
  cachedRollingBallBackground,
  measureRegionRollingBall,
} from "./rolling-ball";

export interface LaneReview {
  measurement: LaneMeasurement;
  rawSum: number;
  lowFraction: number;
  highFraction: number;
}

function rawBand(raster: Raster, region: LaneRegion) {
  const band = region.band;
  let rawSum = 0,
    low = 0,
    high = 0;
  for (let y = band.y; y < band.y + band.height; y++) {
    for (let x = band.x; x < band.x + band.width; x++) {
      const value = raster.pixels[y * raster.width + x];
      rawSum += value;
      if (value === 0) low++;
      if (value === raster.max) high++;
    }
  }
  const area = band.width * band.height;
  return { rawSum, lowFraction: low / area, highFraction: high / area };
}

export function reviewLane(
  image: RealImage,
  region: LaneRegion,
  correction?: BackgroundCorrection,
): LaneReview {
  const raster = imageRaster(image);
  const measured = measureImageRegion(image, region, correction);
  return { measurement: measured, ...rawBand(raster, region) };
}

export interface ProfilePoint {
  y: number;
  raw: number;
  background: number;
  net: number;
}
export function laneProfile(
  raster: Raster,
  region: LaneRegion,
  signal: Signal,
  correction?: BackgroundCorrection,
): ProfilePoint[] {
  const surface =
    correction?.kind === "rolling-ball"
      ? cachedRollingBallBackground(raster, correction.radius, signal)
      : null;
  const localBackground = surface
    ? 0
    : measureRegion(raster, region, signal).backgroundMean;
  const { band } = region;
  return Array.from({ length: band.height }, (_, index) => {
    const y = band.y + index;
    const scan = { ...region, band: { ...band, y, height: 1 } };
    // The rolling-ball implementation applies ImageJ rounding and per-pixel clamping.
    // Calling it for each row keeps the integrated curve identical to the band result.
    const row = surface
      ? measureRegionRollingBall(raster, scan, signal, surface)
      : null;
    let raw = 0;
    for (let x = band.x; x < band.x + band.width; x++)
      raw += raster.pixels[y * raster.width + x];
    const background = (row?.backgroundMean ?? localBackground) * band.width;
    return {
      y,
      raw,
      background,
      net:
        row?.net ?? (signal === "dark" ? background - raw : raw - background),
    };
  });
}

export function profileCsv(
  image: RealImage,
  region: LaneRegion,
  points: ProfilePoint[],
  correction?: BackgroundCorrection,
) {
  const fields = [
    "source_sha256",
    "image_id",
    "source_name",
    "image_revision",
    "lane",
    "polarity",
    "bit_depth",
    "background_method",
    "radius_px",
    "roi_x",
    "roi_width",
    "source_y",
    "raw_sum",
    "background_sum",
    "net",
  ];
  const common = [
    image.hash,
    image.id,
    image.name,
    image.revision,
    region.lane,
    image.signal,
    imageRaster(image).bitDepth,
    correction?.kind ?? "local",
    correction?.kind === "rolling-ball" ? correction.radius : null,
    region.band.x,
    region.band.width,
  ];
  return [
    fields,
    ...points.map((p) => [...common, p.y, p.raw, p.background, p.net]),
  ]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
