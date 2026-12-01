import { describe, expect, it } from "vitest";
import { buildComposedFigureSvg } from "./figure-compose";
import type { LaneRegion } from "./pixels";

const regions: LaneRegion[] = [
  {
    lane: 1,
    band: { x: 10, y: 20, width: 40, height: 16 },
    background: { x: 10, y: 44, width: 40, height: 6 },
    source: "manual",
  },
];
const base = {
  layout: "side-by-side" as const,
  imageHref: "data:image/png;base64,AAAA",
  imageWidth: 400,
  imageHeight: 200,
  regions,
  laneLabels: ["NC <a>", "siX"],
  chartSvg:
    '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500" viewBox="0 0 900 500"><g id="chart">BODY</g></svg>',
  captionLines: [
    "Background: rolling ball r=50 (imagej1-rolling-ball-1)",
    "Normalization: matched-control",
  ],
};

describe("composed figure assembly", () => {
  it("assembles a self-contained SVG with image panel, nested chart, and captions", () => {
    const svg = buildComposedFigureSvg(base);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
      true,
    );
    expect(svg).toContain('href="data:image/png;base64,AAAA"');
    expect(svg).toContain('viewBox="0 0 900 500"');
    expect(svg).toContain("BODY");
    expect(svg).not.toContain('width="900"'); // chart root attributes stripped
    expect(svg).toContain("rolling ball r=50");
    // lane label XML-escaped
    expect(svg).toContain("NC &lt;a&gt;");
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("stacks vertically with different total height than the side-by-side layout", () => {
    const side = buildComposedFigureSvg(base);
    const stacked = buildComposedFigureSvg({ ...base, layout: "stacked" });
    const height = (svg: string) => Number(/height="(\d+)"/.exec(svg)![1]);
    expect(height(stacked)).toBeGreaterThan(height(side));
  });

  it("rejects remote image hrefs and invalid chart input", () => {
    expect(() =>
      buildComposedFigureSvg({ ...base, imageHref: "blob:local" }),
    ).toThrow(/data URL/);
    expect(() =>
      buildComposedFigureSvg({ ...base, chartSvg: "<div>no</div>" }),
    ).toThrow(/chart/);
    expect(() => buildComposedFigureSvg({ ...base, imageWidth: 0 })).toThrow();
  });
});

describe("source-pixel overlays in composed figures", () => {
  it.each([
    {
      width: 100,
      height: 50,
      layout: "side-by-side" as const,
      panelWidth: 652,
    },
    {
      width: 4000,
      height: 750,
      layout: "side-by-side" as const,
      panelWidth: 652,
    },
    { width: 4000, height: 750, layout: "stacked" as const, panelWidth: 1352 },
  ])(
    "maps both source boxes to screen coordinates exactly once ($width px, $layout)",
    ({ width, height, layout, panelWidth }) => {
      const band = { x: width - 20, y: height - 8, width: 20, height: 8 };
      const background = { x: 3, y: 1, width: 10, height: 4 };
      const svg = buildComposedFigureSvg({
        ...base,
        imageWidth: width,
        imageHeight: height,
        layout,
        regions: [{ lane: 1, band, background, source: "manual" }],
      });
      const viewport =
        /<svg x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" viewBox="0 0 (\d+) (\d+)"[^>]*>([\s\S]*?)<\/svg>/.exec(
          svg,
        )!;
      const [left, top, vw, vh, rawW, rawH] = viewport.slice(1, 7).map(Number);
      expect([left, top, vw, rawW, rawH]).toEqual([
        24,
        24,
        panelWidth,
        width,
        height,
      ]);
      expect(vh).toBeCloseTo((panelWidth * height) / width, 10);
      expect(viewport[7]).toContain(
        `<image href="data:image/png;base64,AAAA" x="0" y="0" width="${width}" height="${height}"`,
      );
      const boxes = Array.from(
        viewport[7].matchAll(
          /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g,
        ),
        (m) => m.slice(1, 5).map(Number),
      );
      expect(boxes).toHaveLength(2);
      [band, background].forEach((original, i) => {
        const [x, y, w, h] = boxes[i];
        const actual = [
          left + (x * vw) / rawW,
          top + (y * vh) / rawH,
          (w * vw) / rawW,
          (h * vh) / rawH,
        ];
        const scale = panelWidth / width;
        const expected = [
          24 + original.x * scale,
          24 + original.y * scale,
          original.width * scale,
          original.height * scale,
        ];
        actual.forEach((v, k) => expect(v).toBeCloseTo(expected[k], 9));
      });
      expect(svg.indexOf('data-lane-label="1"')).toBeGreaterThan(
        svg.indexOf("</svg>"),
      );
    },
  );

  it("reserves space below edge bands for unabridged labels and keeps them clear of the chart", () => {
    const long = "W".repeat(110);
    const edgeRegions: LaneRegion[] = [0, 1, 98].map((x, i) => ({
      ...regions[0],
      lane: i + 1,
      band: { x, y: 49, width: 2, height: 1 },
    }));
    const svg = buildComposedFigureSvg({
      ...base,
      layout: "stacked",
      imageWidth: 100,
      imageHeight: 50,
      regions: edgeRegions,
      laneLabels: ["左端泳道", long, "Right edge"],
      captionLines: [],
    });
    const labels = Array.from(
      svg.matchAll(
        /<text data-lane-label="(\d+)" x="([^"]+)" y="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g,
      ),
    );
    expect(labels).toHaveLength(3);
    const chartTop = Number(
      /<svg x="[^"]+" y="([^"]+)" [^>]*viewBox="0 0 900 500"/.exec(svg)![1],
    );
    for (const row of labels) {
      const x = Number(row[2]),
        y = Number(row[3]);
      const parts = Array.from(
        row[4].matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g),
        (m) => m[1],
      );
      const half =
        (Math.max(...parts.map((s) => Array.from(s).length)) * 13) / 2;
      expect(x - half).toBeGreaterThanOrEqual(24);
      expect(x + half).toBeLessThanOrEqual(24 + 1352);
      expect(y).toBeGreaterThan(24 + 1352 / 2);
      expect(y + (parts.length - 1) * 18 + 4).toBeLessThan(chartTop);
      if (row[1] === "2") {
        expect(parts.join("")).toBe(long);
        expect(parts.length).toBeGreaterThan(1);
      }
    }
    expect(Number(labels[1][3])).toBeGreaterThan(Number(labels[0][3]));
  });

  it("draws only background rectangles actually used for quantification", () => {
    for (const backgroundKind of ["local", "rolling-ball"] as const) {
      const svg = buildComposedFigureSvg({ ...base, backgroundKind });
      expect(svg).toContain('stroke="#148677"');
      expect(svg.includes('stroke="#6d8baf"')).toBe(backgroundKind === "local");
      expect(svg.includes("stroke-dasharray")).toBe(backgroundKind === "local");
    }
  });
});
