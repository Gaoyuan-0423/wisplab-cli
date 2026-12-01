import { describe, it, expect } from "vitest";
import { encode } from "fast-png";
import { imageRaster, type RealImage } from "./model";
import { laneProfile, profileCsv, reviewLane } from "./exposure-review";
import type { LaneRegion, Signal } from "./pixels";
import { measureRegion } from "./pixels";
import {
  measureRegionRollingBall,
  cachedRollingBallBackground,
} from "./rolling-ball";

describe("exposure review uses native pixels and the selected quantitative method", () => {
  for (const depth of [8, 16] as const)
    for (const signal of ["dark", "light"] as Signal[]) {
      it(
        depth +
          "-bit " +
          signal +
          " preserves endpoints, signed local subtraction and rolling-ball rounding",
        () => {
          const max = 2 ** depth - 1,
            w = 34,
            h = 48;
          const pixels =
            depth === 8 ? new Uint8Array(w * h) : new Uint16Array(w * h);
          const band = { x: 7, y: 8, width: 12, height: 12 },
            background = { ...band, y: 29, height: 5 };
          const region: LaneRegion = {
            lane: 1,
            band,
            background,
            source: "manual",
          };
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const depthScale = depth === 8 ? 1 : 253;
              const peak = y === 10 || y === 16 ? 60 : 0;
              const v =
                (40 + y + (x % 5) + (x >= 7 && x < 19 ? peak : 0)) * depthScale;
              pixels[y * w + x] = signal === "light" ? v : max - v;
            }
          pixels[band.y * w + band.x] = 0;
          pixels[band.y * w + band.x + 1] = max;
          const image = {
            id: "fixture",
            hash: "testhash",
            name: "=plate.png",
            revision: 1,
            bytes: encode({
              width: w,
              height: h,
              depth,
              channels: 1,
              data: pixels,
            }),
            signal,
          } as RealImage;
          const raster = imageRaster(image);
          for (const correction of [
            { kind: "local" },
            { kind: "rolling-ball", radius: 12 },
          ] as const) {
            const r = reviewLane(image, region, correction);
            expect(r.lowFraction).toBe(1 / 144);
            expect(r.highFraction).toBe(1 / 144);
            const independent =
              correction.kind === "local"
                ? measureRegion(raster, region, signal)
                : measureRegionRollingBall(
                    raster,
                    region,
                    signal,
                    cachedRollingBallBackground(raster, 12, signal),
                  );
            const profile = laneProfile(raster, region, signal, correction);
            expect(profile.reduce((n, p) => n + p.net, 0)).toBeCloseTo(
              independent.net,
              6,
            );
            expect(profile.reduce((n, p) => n + p.raw, 0)).toBe(r.rawSum);
            expect(profile[2].net).toBeGreaterThan(profile[3].net);
            expect(profile[8].net).toBeGreaterThan(profile[7].net);
            expect(profile.map((p) => p.y)).toEqual(
              Array.from({ length: 12 }, (_, i) => 8 + i),
            );
            const csv = profileCsv(image, region, profile, correction);
            expect(csv.split("\r\n")).toHaveLength(13);
            expect(csv).toContain('"\'=plate.png"');
          }
        },
      );
    }
});
