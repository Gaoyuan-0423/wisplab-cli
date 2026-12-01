import { imageRaster, type RealImage, type RealProject } from "./model";
import type { PublicationRow } from "./publication-settings";
import type { Rect } from "./pixels";

function visibleBands(image: RealImage, crop: Rect) {
  return image.regions.filter(({ band }) => {
    const x = band.x + band.width / 2,
      y = band.y + band.height / 2;
    return (
      x >= crop.x &&
      x < crop.x + crop.width &&
      y >= crop.y &&
      y < crop.y + crop.height
    );
  });
}

/** Match original dimensions and measured lane positions before sharing display coordinates. */
export function linkedPublicationCrops(
  project: RealProject,
  rows: PublicationRow[],
  sourceId: string,
) {
  const source = rows.find((row) => row.id === sourceId);
  const original = project.images.find((image) => image.id === source?.imageId);
  if (
    !source ||
    !original ||
    original.excluded ||
    !original.replicate.trim() ||
    !original.membrane.trim()
  )
    return [];
  const raster = imageRaster(original);
  const lanes = visibleBands(original, source.crop);
  if (!lanes.length) return [];
  return rows.flatMap((row) => {
    const candidate = project.images.find((image) => image.id === row.imageId);
    if (
      !candidate ||
      candidate.id === original.id ||
      candidate.excluded ||
      candidate.replicate !== original.replicate ||
      candidate.membrane !== original.membrane
    )
      return [];
    const target = imageRaster(candidate);
    const crop = { ...source.crop, y: row.crop.y };
    if (
      target.width !== raster.width ||
      target.height !== raster.height ||
      crop.y + crop.height > target.height
    )
      return [];
    const targetLanes = visibleBands(candidate, crop);
    if (
      targetLanes.length !== lanes.length ||
      !lanes.every(({ lane, band }) => {
        const other = targetLanes.find((entry) => entry.lane === lane)?.band;
        return (
          other &&
          Math.max(band.x, other.x) <
            Math.min(band.x + band.width, other.x + other.width)
        );
      })
    )
      return [];
    if (
      crop.x === row.crop.x &&
      crop.width === row.crop.width &&
      crop.height === row.crop.height
    )
      return [];
    return [{ ...row, crop }];
  });
}
