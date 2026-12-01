import { describe, expect, it } from "vitest";
import { decode, encode } from "fast-png";
import { cropBlotPreview, publicationSlideSections } from "./publication-pptx";

describe("editable WB slides", () => {
  it("preserves individual original-grid crop pixels, including both edges", () => {
    const bytes = Uint8Array.from({ length: 20 }, (_, i) => i * 10);
    const source = decode(
      encode({ width: 5, height: 4, channels: 1, depth: 8, data: bytes }),
    );
    const uri = cropBlotPreview(source, { x: 1, y: 1, w: 4, h: 3 });
    const crop = decode(Buffer.from(uri.split(",")[1], "base64"));
    expect([crop.width, crop.height, crop.channels]).toEqual([4, 3, 1]);
    expect([...crop.data]).toEqual([
      60, 70, 80, 90, 110, 120, 130, 140, 160, 170, 180, 190,
    ]);
    expect(() => cropBlotPreview(source, { x: 1, y: 1, w: 5, h: 4 })).toThrow();
  });
  it("splits 24 tall rows only at free boundaries, keeping a chart and overlapping rows on one slide", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({
      top: i * 500,
      bottom: i * 500 + 470,
      items: [],
    }));
    rows[8].bottom = rows[11].bottom;
    const pages = publicationSlideSections(rows, 12000, 100);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flatMap((p) => p.blocks)).toEqual(rows);
    expect(pages.every((p) => (p.bottom - p.top) / 100 <= 56)).toBe(true);
    const page = pages.find((p) => p.blocks.includes(rows[8]))!;
    expect(page.blocks).toEqual(expect.arrayContaining(rows.slice(8, 12)));
    for (const page of pages) {
      expect(
        page.blocks.every((b) => b.top >= page.top && b.bottom <= page.bottom),
      ).toBe(true);
    }
  });
  it("preserves the canvas when the whole figure fits one slide", () => {
    const b = { top: 60, bottom: 500, items: [] };
    expect(publicationSlideSections([b], 700, 100)).toEqual([
      { top: 0, bottom: 700, blocks: [b] },
    ]);
  });
});
