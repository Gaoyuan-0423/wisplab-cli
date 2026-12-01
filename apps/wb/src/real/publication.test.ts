import { linkedPublicationCrops } from "./publication-crop";
import { beforeAll, describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { decode, encode } from "fast-png";
import { strFromU8, unzipSync } from "fflate";
import {
  createRealProject,
  importRealImages,
  importRealProject,
  results,
  descriptiveStatistics,
  updateRealImage,
  selectExposureSource,
  type RealProject,
} from "./model";
import {
  buildPublicationSvg,
  buildSourceDataHtml,
  createPublicationRow,
  defaultPublication,
  exportPublicationBundle,
  eligiblePublicationChartProteins,
  wrapPublicationText,
  publicationPreflight,
} from "./publication";

beforeAll(() => {
  if (!globalThis.crypto?.subtle)
    Object.defineProperty(globalThis, "crypto", {
      value: webcrypto,
      configurable: true,
    });
});

async function fixture(): Promise<RealProject> {
  let project = await importRealImages(
    createRealProject("Test <fig> & report"),
    [0, 1, 2].map((seed) => ({
      name: `Protein_${seed + 1}.png`,
      bytes: encode({
        width: 600,
        height: 100,
        depth: 16,
        channels: 1,
        data: new Uint16Array(600 * 100).fill(18000 + seed),
      }),
    })),
  );
  project = updateRealImage(project, project.images[0].id, {
    protein: '<script>alert("protein")</script>',
    membrane: "M1",
    regions: [
      {
        lane: 1,
        band: { x: 30, y: 20, width: 40, height: 20 },
        background: { x: 30, y: 60, width: 40, height: 20 },
        source: "manual",
      },
      {
        lane: 2,
        band: { x: 350, y: 20, width: 30, height: 20 },
        background: { x: 350, y: 60, width: 30, height: 20 },
        source: "manual",
      },
    ],
  });
  project = updateRealImage(project, project.images[2].id, { excluded: true });
  return project;
}

describe("publication exports", () => {
  it("shares display geometry only for matched membranes, dimensions and measured lanes, preserving each original Y", async () => {
    const base = await fixture();
    const original = { ...base.images[0], replicate: "R1", membrane: "M" };
    const paired = {
      ...base.images[1],
      role: "reference" as const,
      replicate: "R1",
      membrane: "M",
      regions: original.regions,
    };
    const project = { ...base, images: [original, paired] };
    const a = createPublicationRow(project, original.id),
      b = createPublicationRow(project, paired.id);
    a.crop = { x: 10, y: 12, width: 410, height: 42 };
    b.crop = { x: 0, y: 14, width: 430, height: 44 };
    const rows = [a, b],
      before = structuredClone(rows);
    expect(linkedPublicationCrops(project, rows, a.id)).toEqual([
      { ...b, crop: { ...a.crop, y: 14 } },
    ]);
    expect(rows).toEqual(before);
    for (const incompatible of [
      { ...paired, membrane: "other" },
      { ...paired, replicate: "R2" },
      { ...paired, excluded: true },
      { ...paired, regions: [] },
      {
        ...paired,
        regions: paired.regions.map((region) => ({
          ...region,
          band: { ...region.band, x: region.band.x + 70 },
        })),
      },
    ])
      expect(
        linkedPublicationCrops(
          { ...project, images: [original, incompatible] },
          rows,
          a.id,
        ),
      ).toEqual([]);
    const movedHeight = { ...b, crop: { ...b.crop, y: 70, height: 18 } };
    expect(linkedPublicationCrops(project, [a, movedHeight], a.id)).toEqual([]);
    const smaller = await importRealImages(
      createRealProject("dimension mismatch"),
      [
        {
          name: "small.png",
          bytes: encode({
            width: 500,
            height: 100,
            channels: 1,
            depth: 8,
            data: new Uint8Array(50000),
          }),
        },
      ],
    );
    expect(
      linkedPublicationCrops(
        {
          ...project,
          images: [original, { ...paired, bytes: smaller.images[0].bytes }],
        },
        rows,
        a.id,
      ),
    ).toEqual([]);
  });

  it("starts with no figure rows and preserves all sources including excluded originals", async () => {
    const project = await fixture();
    const settings = defaultPublication(project);
    expect(settings.title).toBe(project.name);
    expect(settings.presentation).toBe("paper");
    expect(settings.rows).toEqual([]);
    expect(settings.sources.map((source) => source.imageId)).toEqual(
      project.images.map((image) => image.id),
    );
    expect(
      settings.sources.every((source) => source.kind === "unspecified"),
    ).toBe(true);
    const row = createPublicationRow(project, project.images[0].id);
    expect(row).toMatchObject({
      panel: "A",
      molecularWeight: "",
      imageId: project.images[0].id,
    });
    expect(row.crop).toEqual({ x: 24, y: 14, width: 362, height: 32 });
    expect(createPublicationRow(project, project.images[1].id).crop).toEqual({
      x: 0,
      y: 0,
      width: 600,
      height: 100,
    });
  });

  it("computes DPI from crop pixels and actual image width, independently of output metadata", async () => {
    const project = await fixture();
    const settings = defaultPublication(project);
    const row = createPublicationRow(project, project.images[1].id);
    settings.rows.push(row);
    settings.widthMm = 80;
    expect(
      publicationPreflight(project, settings).some(
        (issue) => issue.code === "LOW_EFFECTIVE_DPI",
      ),
    ).toBe(true); // 600/(80*.66/25.4)=289
    settings.rows[0].crop.width = 600;
    settings.widthMm = 200;
    const issue = publicationPreflight(project, settings).find(
      (item) => item.code === "LOW_EFFECTIVE_DPI",
    )!;
    expect(issue.messageEn).toContain("115 effective DPI");
    expect(issue.rowId).toBe(row.id);
    settings.rows[0].crop = { x: 500, y: 0, width: 200, height: 30 };
    expect(
      publicationPreflight(project, settings).some(
        (item) =>
          item.code === "CROP_OUT_OF_BOUNDS" && item.severity === "error",
      ),
    ).toBe(true);
    expect(() => buildPublicationSvg(project, settings, "en")).toThrow();
    settings.rows[0].imageId = "missing";
    expect(
      publicationPreflight(project, settings).some(
        (item) => item.code === "ORIGINAL_MISSING",
      ),
    ).toBe(true);
  });

  it("escapes text, keeps physical sizing and original-coordinate lane spacing without mutating ROIs", async () => {
    const project = await fixture();
    const before = structuredClone(project);
    const settings = defaultPublication(project);
    const row = createPublicationRow(project, project.images[0].id);
    row.crop = { x: 0, y: 0, width: 600, height: 100 };
    row.molecularWeight = "55 <text>";
    settings.rows.push(row);
    const svg = buildPublicationSvg(project, settings, "en");
    expect(svg).toContain('width="180mm"');
    expect(svg).toContain('viewBox="0 0 1000 ');
    expect(svg).toContain("DRAFT");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("55 &lt;text&gt;");
    expect(svg).toContain(" kDa</tspan>");
    expect(svg).toContain('data-crop="{&quot;x&quot;:0');
    expect(svg).toContain('data-lane="1"><text x="265"');
    expect(svg).toContain('data-lane="2"><text x="611.5"');
    expect(svg).not.toContain(project.images[0].hash.slice(0, 12));
    expect(svg).toContain("Unreviewed");
    const { presentation: _unused, ...legacy } = settings;
    expect(buildPublicationSvg(project, legacy, "en")).toContain(
      project.images[0].hash.slice(0, 12),
    );
    expect(project).toEqual(before);
  });

  it("joins actual contributing source bands to the current chart and preserves the numeric mapping", async () => {
    const bytes = await readFile(
      new URL("../../public/examples/real/example.realwb.zip", import.meta.url),
    );
    const project = await importRealProject(
      new Blob([Uint8Array.from(bytes).buffer]),
    );
    const target = project.images.find((image) => image.role === "target")!;
    const reference = project.images.find(
      (image) => image.role === "reference",
    )!;
    const settings = defaultPublication(project);
    settings.rows = [target, reference].map((image) =>
      createPublicationRow(project, image.id),
    );
    settings.rows[1].panel = "B";
    settings.chartProtein = target.protein;
    const currents = results(project),
      groups = descriptiveStatistics(project);
    expect(
      eligiblePublicationChartProteins(project, settings, currents, groups),
    ).toEqual([target.protein]);
    const chart = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 335" data-wb-protein="${target.protein}" data-wb-project="${project.id}" data-wb-revision="${project.updatedAt}" data-wb-language="en" data-wb-presentation="paper" data-wb-style="bars"><text x="10" y="20">Synthetic data chart</text></svg>`;
    expect(() => buildPublicationSvg(project, settings, "en")).toThrow(
      /missing/,
    );
    expect(() =>
      buildPublicationSvg(
        project,
        settings,
        "en",
        chart.replace('="bars"', '="paired"'),
      ),
    ).toThrow(/match/);
    expect(() =>
      buildPublicationSvg(
        { ...project, updatedAt: "new" },
        settings,
        "en",
        chart,
      ),
    ).toThrow(/match/);
    await expect(
      exportPublicationBundle(project, settings, "zh", chart),
    ).rejects.toThrow(/match/);
    const svg = buildPublicationSvg(project, settings, "en", chart);
    expect(svg.match(/data-publication-crop="true"/g)).toHaveLength(2);
    expect(svg.match(/data-publication-chart="true"/g)).toHaveLength(1);
    expect(svg).toContain(btoa(chart));
    const files = unzipSync(
      new Uint8Array(
        await (
          await exportPublicationBundle(project, settings, "en", chart)
        ).arrayBuffer(),
      ),
    );
    expect(strFromU8(files["figure.svg"])).toBe(svg);
    const metadata = JSON.parse(strFromU8(files["provenance.json"]));
    expect(metadata.statisticsChart.summaries).toEqual(
      groups.filter((group) => group.protein === target.protein),
    );
    expect(metadata.statisticsChart.representativeRowIds).toEqual([
      settings.rows[0].id,
    ]);
    const included = metadata.statisticsChart.plotted;
    expect(included.length).toBe(6);
    for (const row of included) {
      expect(
        currents.find(
          (result) =>
            result.imageId === row.imageId && result.lane === row.lane,
        )?.fold,
      ).toBe(row.fold);
      expect(strFromU8(files["source-data.html"])).toContain(row.imageId);
    }
    settings.rows[0].crop = { x: 0, y: 0, width: 1, height: 1 };
    expect(
      eligiblePublicationChartProteins(project, settings, currents, groups),
    ).toEqual([]);
    expect(
      publicationPreflight(project, settings).map((issue) => issue.code),
    ).toContain("CHART_TARGET_MISMATCH");
    await expect(
      exportPublicationBundle(project, settings, "en", chart),
    ).rejects.toThrow(/match/);
    settings.rows = [settings.rows[1]];
    expect(() => buildPublicationSvg(project, settings, "en", chart)).toThrow(
      /match/,
    );
  });

  it("embeds only the exact original-depth crop in the paper image; review and source HTML retain full original extents", async () => {
    const values = new Uint16Array([
      1, 255, 257, 1024, 65535, 65534, 32896, 17777, 96, 700, 229, 431,
    ]);
    const bytes = encode({
      width: 4,
      height: 3,
      depth: 16,
      channels: 1,
      data: values,
    });
    const project = await importRealImages(createRealProject("16-bit crop"), [
      { name: "protein.png", bytes },
    ]);
    const settings = defaultPublication(project);
    const row = createPublicationRow(project, project.images[0].id);
    row.crop = { x: 1, y: 1, width: 2, height: 2 };
    settings.rows = [row];
    const embedded = (svg: string) =>
      decode(
        Uint8Array.from(
          Buffer.from(
            /<image href="data:image\/png;base64,([^"]+)"/.exec(svg)![1],
            "base64",
          ),
        ),
      );
    const paper = embedded(buildPublicationSvg(project, settings, "en"));
    expect([paper.width, paper.height, paper.depth]).toEqual([2, 2, 8]);
    expect([...paper.data]).toEqual(
      [5, 6, 9, 10].map((i) => Math.round((values[i] * 255) / 65535)),
    );
    const review = embedded(
      buildPublicationSvg(
        project,
        { ...settings, presentation: "review" },
        "en",
      ),
    );
    expect([review.width, review.height]).toEqual([4, 3]);
    expect([...review.data]).toEqual(
      [...values].map((v) => Math.round((v * 255) / 65535)),
    );
    const html = buildSourceDataHtml(project, settings, "en");
    expect([embedded(html).width, embedded(html).height]).toEqual([4, 3]);
  });

  it("keeps common protein labels whole and breaks long English annotations between words", () => {
    for (const label of ["Reference", "GAPDH", "β-actin"])
      expect(wrapPublicationText(label, 96, 16)).toEqual([label]);
    expect(wrapPublicationText("Synthetic protein", 96, 16)).toEqual([
      "Synthetic",
      "protein",
    ]);
    expect(wrapPublicationText("Loading control", 96, 16)).toEqual([
      "Loading",
      "control",
    ]);
    expect(
      wrapPublicationText("the mean relative to control", 76, 14).join(" "),
    ).toBe("the mean relative to control");
  });

  it("fits tall crops without distortion and moves long labels into a readable row heading", async () => {
    const project = await fixture();
    const settings = defaultPublication(project);
    const row = createPublicationRow(project, project.images[0].id);
    row.crop = { x: 0, y: 0, width: 1, height: 100 };
    row.label = "long protein ".repeat(7).trim();
    settings.rows.push(row);
    const svg = buildPublicationSvg(project, settings, "en");
    expect(svg).toMatch(
      /data-publication-crop="true"[^>]*width="2.65" height="265"/,
    );
    const height = Number(/viewBox="0 0 1000 ([\d.]+)/.exec(svg)?.[1]);
    expect(height).toBeLessThan(500);
    expect(svg.replace(/<[^>]*>/g, "")).toContain(row.label);
  });

  it("includes every complete original preview and explicit source/row mappings in script-free offline HTML", async () => {
    const project = await fixture();
    project.images[1] = {
      ...project.images[1],
      note: '<img src="https://bad.test/" onerror="evil()">',
    };
    const settings = defaultPublication(project);
    settings.sources[0].kind = "overlay";
    const row = createPublicationRow(project, project.images[0].id);
    settings.rows.push(row);
    const html = buildSourceDataHtml(project, settings, "en");
    for (const image of project.images) {
      expect(html).toContain(`data-image-id="${image.id}"`);
      expect(html).toContain(image.hash);
    }
    expect(html.match(/href="data:image\/png;base64,/g)).toHaveLength(3);
    expect(html).toContain("16-bit");
    expect(html).toContain("Overlay / target");
    expect(html).toContain("Excluded from quantification");
    expect(html).toContain(row.id);
    expect(html).toContain("project.realwb.zip");
    expect(html).toContain('viewBox="0 0 600 100"');
    expect(html).toContain('class="annotations"');
    expect(html).toContain("break-before:page");
    expect(html).toContain("All originals by experiment and membrane");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toContain("<script");
    expect(html).not.toContain('<img src="https://');
    expect(html).toContain("&lt;img src=&quot;https://bad.test/");
  });

  it("exports each original with its recorded exposure source, preserving manual exclusions", async () => {
    let project = await fixture();
    const [first, selected, excluded] = project.images;
    for (const image of [selected, excluded]) {
      project = updateRealImage(project, image.id, {
        replicate: first.replicate,
        membrane: first.membrane,
        protein: first.protein,
        role: first.role,
      });
    }
    project = selectExposureSource(project, selected.id);
    const settings = defaultPublication(project);
    const bundle = await exportPublicationBundle(project, settings, "en");
    const files = unzipSync(new Uint8Array(await bundle.arrayBuffer()));
    const records = JSON.parse(strFromU8(files["provenance.json"])).images;
    expect(
      records.map((record: { id: string; name: string }) => [
        record.id,
        record.name,
      ]),
    ).toEqual(project.images.map((image) => [image.id, image.name]));
    expect(records[0]).toMatchObject({
      exposureSelection: "alternative",
      exposureSourceId: selected.id,
      exposureSourceName: selected.name,
      excluded: true,
    });
    expect(records[1]).toMatchObject({
      exposureSelection: "selected-source",
      exposureSourceId: selected.id,
      exposureSourceName: selected.name,
      excluded: false,
    });
    expect(records[2]).toMatchObject({
      exposureSelection: "not-recorded",
      exposureSourceId: null,
      exposureSourceName: null,
      excluded: true,
    });
    const archive = unzipSync(files["project.realwb.zip"]);
    const manifest = JSON.parse(strFromU8(archive["manifest.json"]));
    for (const im of manifest.images)
      expect(archive[im.path]).toEqual(
        project.images.find((image) => image.id === im.id)!.bytes,
      );
    expect(
      manifest.images.map(
        (im: { exposureSourceId?: string }) => im.exposureSourceId ?? null,
      ),
    ).toEqual([selected.id, selected.id, null]);
    const html = strFromU8(files["source-data.html"]);
    const sections = Array.from(
      html.matchAll(/<section id="source-\d+"[\s\S]*?<\/section>/g),
      (match) => match[0],
    );
    expect(sections).toHaveLength(3);
    expect(sections[0]).toContain(
      `This image is an alternate exposure · ${selected.name} (${selected.id})`,
    );
    expect(sections[1]).toContain(
      `This image is the selected source · ${selected.name} (${selected.id})`,
    );
    expect(sections[2]).toContain("No explicit exposure selection recorded");
    expect(sections[2]).not.toContain("This image is an alternate exposure");
    expect(buildSourceDataHtml(project, settings, "zh")).toContain(
      `此图是同组备选曝光 · ${selected.name} (${selected.id})`,
    );
  });

  it("packages original bytes unchanged with mappings and CSVs, including source-only exports", async () => {
    const project = await fixture();
    const settings = defaultPublication(project);
    settings.rows.push(createPublicationRow(project, project.images[0].id));
    settings.sources[0].kind = "ecl";
    const before = structuredClone(project);
    const blob = await exportPublicationBundle(project, settings, "en");
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual([
      "figure.svg",
      "project.realwb.zip",
      "provenance.json",
      "results.csv",
      "source-data.html",
      "statistics.csv",
    ]);
    const nested = unzipSync(files["project.realwb.zip"]);
    for (const image of project.images)
      expect(nested[`originals/${image.id}.png`]).toEqual(image.bytes);
    const metadata = JSON.parse(strFromU8(files["provenance.json"]));
    expect(metadata.publication).toEqual(settings);
    expect(metadata.images).toHaveLength(3);
    expect(metadata.images[0].sourceKind).toBe("ecl");
    expect(metadata.images[0].publicationRows).toEqual(settings.rows);
    expect(metadata.images[2].excluded).toBe(true);
    expect(strFromU8(files["results.csv"])).toContain("image_sha256");
    expect(strFromU8(files["statistics.csv"])).toContain(
      "exact_input_pairs_and_provenance_json",
    );
    expect(project).toEqual(before);
    const sourceOnly = unzipSync(
      new Uint8Array(
        await (
          await exportPublicationBundle(
            project,
            defaultPublication(project),
            "zh",
          )
        ).arrayBuffer(),
      ),
    );
    expect(sourceOnly["figure.svg"]).toBeUndefined();
    expect(sourceOnly["source-data.html"]).toBeDefined();
  });

  it("never pairs empty identifiers and labels multiple matching references as ambiguous candidates", async () => {
    let project = await fixture();
    project = {
      ...project,
      images: project.images.map((image, index) => ({
        ...image,
        replicate: "",
        membrane: "",
        excluded: false,
        role: index === 0 ? ("target" as const) : ("reference" as const),
      })),
    };
    let html = buildSourceDataHtml(project, defaultPublication(project), "en");
    expect(html).toContain("identifiers-missing: None");
    expect(html).not.toContain("ambiguous-candidates:");
    project = {
      ...project,
      images: project.images.map((image) => ({
        ...image,
        replicate: "E1",
        membrane: "M1",
      })),
    };
    html = buildSourceDataHtml(project, defaultPublication(project), "en");
    expect(html).toContain(`ambiguous-candidates: ${project.images[1].name}`);
    expect(html).toContain("do not establish a confirmed correct pairing");
  });

  it.each(["local", "rolling-ball"] as const)(
    "describes the actual %s measurement and shows only participating background overlays",
    async (kind) => {
      const base = await fixture();
      const project: RealProject = {
        ...base,
        backgroundCorrection:
          kind === "rolling-ball" ? { kind, radius: 20 } : { kind },
      };
      const settings = defaultPublication(project);
      const files = unzipSync(
        new Uint8Array(
          await (
            await exportPublicationBundle(project, settings, "en")
          ).arrayBuffer(),
        ),
      );
      const metadata = JSON.parse(strFromU8(files["provenance.json"]));
      const html = strFromU8(files["source-data.html"]);
      expect(html).toContain('stroke="#00866f"'); // band ROIs remain in both modes
      expect(metadata.intensityModel).toContain("RGB arithmetic channel mean");
      if (kind === "local") {
        expect(metadata.intensityModel).toContain(
          "dark net=area*backgroundMean-bandSum",
        );
        expect(metadata.intensityModel).not.toContain("Rolling-ball net=");
        expect(html).toContain('stroke="#2774b9"');
        expect(html).toContain("blue dashed: local backgrounds");
      } else {
        expect(metadata.intensityModel).toContain(
          "Rolling-ball net=sum(max-correctedPixel)",
        );
        expect(metadata.intensityModel).toContain(
          "sum(correctedPixel) for light bands",
        );
        expect(metadata.intensityModel).not.toContain(
          "net=area*backgroundMean-bandSum",
        );
        expect(metadata.intensityModel).toContain("quantized and clamped");
        expect(html).not.toContain('stroke="#2774b9"');
        expect(html).not.toContain("blue dashed:");
        expect(html).toContain("rolling-ball background surface");
        expect(html).toContain("not local background rectangles");
        expect(html).toContain(
          "stored local background coordinates remain only in the ROI records",
        );
      }
      expect(project.images[0].regions).toEqual(base.images[0].regions);
    },
  );
});
