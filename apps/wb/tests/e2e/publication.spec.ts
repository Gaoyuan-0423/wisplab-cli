import { test, expect, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { encode as encodePng, decode as decodePng } from "fast-png";
import { unzipSync, strFromU8 } from "fflate";
import { encodeFigureTiff } from "../../src/real/figure-export";

// Synthetic fixtures only. Native 16-bit samples are generated directly, never
// recovered from a displayed image. Rectangular bands match the real-image suite.
function syntheticFile(name: string, depth: 8 | 16, levels: number[]) {
  const width = 100;
  const height = 64;
  const scale = depth === 16 ? 257 : 1;
  const samples = new Uint16Array(width * height).fill(220 * scale);
  for (let lane = 0; lane < levels.length; lane++)
    for (let y = 20; y < 28; y++)
      for (let x = 12 + lane * 43; x < 30 + lane * 43; x++)
        samples[y * width + x] = levels[lane] * scale;
  let bytes: Uint8Array;
  if (name.endsWith(".tif")) {
    const rgba = new Uint8Array(width * height * 4);
    samples.forEach((value, i) => rgba.set([value, value, value, 255], i * 4));
    bytes = encodeFigureTiff(width, height, rgba);
  } else {
    bytes = encodePng({
      width,
      height,
      depth,
      channels: 1,
      data: depth === 16 ? samples : Uint8Array.from(samples),
    });
  }
  return {
    name,
    mimeType: name.endsWith(".tif") ? "image/tiff" : "image/png",
    buffer: Buffer.from(bytes),
  };
}

async function openEnglish(page: Page, baseURL?: string) {
  await page.goto(`${baseURL ?? ""}/?lang=zh#real`);
  await expect(
    page.getByRole("heading", {
      name: "真实 Western blot 工作区",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "切换到英文", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Real Western blot workspace",
      exact: true,
    }),
  ).toBeVisible();
  await saved(page);
}

async function saved(page: Page) {
  await expect(page.locator(".real-save-status")).toHaveText("Saved locally");
}

async function downloadBytes(page: Page, button: string) {
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: button, exact: true }).click();
  const download = await event;
  return readFile((await download.path())!);
}

async function archive(page: Page) {
  const bytes = await downloadBytes(page, "Export project");
  const entries = unzipSync(bytes);
  return {
    bytes,
    entries,
    manifest: JSON.parse(strFromU8(entries["manifest.json"])),
  };
}

test("publication editing, bilingual persistence and source exports preserve native analysis and originals", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openEnglish(page);
  const files = [
    syntheticFile("Target_rep1.tif", 8, [120, 160]),
    syntheticFile("Reference_rep1.png", 16, [150, 185]),
  ];
  await page
    .getByLabel("Choose original WB images", { exact: true })
    .setInputFiles(files);
  await expect(page.locator(".real-mapping-table tbody tr")).toHaveCount(2);
  await expect(page.locator(".real-mapping-table")).toContainText("8-bit TIFF");
  await expect(page.locator(".real-mapping-table")).toContainText("16-bit PNG");
  await page
    .getByLabel("Lane description", { exact: true })
    .fill("1=NC; 2=Drug");
  await page
    .getByRole("button", { name: "Parse & preview", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm for all images", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Propose & calculate all", exact: true })
    .click();
  await expect(page.locator(".real-result-table tbody tr")).toHaveCount(2);
  await saved(page);
  const before = await archive(page);
  const resultsBefore = (await downloadBytes(page, "CSV")).toString("utf8");
  expect(before.manifest.images[0].regions.length).toBeGreaterThan(0);

  const title = "Figure <script>alert(1)</script> & review";
  const targetLabel = "Target <b>A & B</b>";
  await page.getByLabel("Figure title", { exact: true }).fill(title);
  await page.getByLabel("Figure width (mm)", { exact: true }).fill("120");
  for (const file of files) {
    await page
      .getByLabel("Image to add to figure", { exact: true })
      .selectOption({ label: file.name });
    await page
      .getByRole("button", { name: "Add to figure", exact: true })
      .click();
  }
  await page
    .getByLabel("Figure row 1: label", { exact: true })
    .fill(targetLabel);
  await page.getByLabel("Figure row 1: panel", { exact: true }).fill("A");
  await page
    .getByLabel("Figure row 1: molecular weight", { exact: true })
    .fill("42");
  await page
    .getByLabel("Figure row 2: label", { exact: true })
    .fill("Reference");
  await page.getByLabel("Figure row 2: panel", { exact: true }).fill("B");
  for (const row of [1, 2]) {
    // Narrow the display crop first so subsequent origins remain in bounds.
    for (const [field, value] of [
      ["width", "90"],
      ["height", "24"],
      ["x", "5"],
      ["y", "12"],
    ]) {
      const input = page.getByLabel(`Figure row ${row}: ${field}`, {
        exact: true,
      });
      await input.fill(value);
      await input.press("Tab");
    }
  }
  await page.locator(".publication-sources > summary").click();
  await page
    .getByLabel("Original type: Target_rep1.tif", { exact: true })
    .selectOption("ecl");
  await page
    .getByLabel("Original type: Reference_rep1.png", { exact: true })
    .selectOption("long-exposure");
  const cropWidth = page.getByLabel("Figure row 2: width", { exact: true });
  await cropWidth.fill("96");
  await cropWidth.press("Tab");
  await expect(cropWidth).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("button", { name: "Export figure SVG", exact: true }),
  ).toBeDisabled();
  await cropWidth.press("Escape");
  await cropWidth.press("Tab");
  await expect(cropWidth).toHaveValue("90");
  await expect(cropWidth).toHaveAttribute("aria-invalid", "false");
  await page
    .getByRole("button", { name: "Figure row 2: move up", exact: true })
    .click();
  await expect(
    page.getByLabel("Figure row 1: label", { exact: true }),
  ).toHaveValue("Reference");
  await expect(
    page.getByLabel("Figure row 2: label", { exact: true }),
  ).toHaveValue(targetLabel);
  await saved(page);

  const changed = await archive(page);
  expect(changed.manifest.images).toEqual(before.manifest.images);
  expect((await downloadBytes(page, "CSV")).toString("utf8")).toBe(
    resultsBefore,
  );
  expect(changed.manifest.publication.title).toBe(title);
  expect(changed.manifest.publication.widthMm).toBe(120);
  expect(changed.manifest.publication.rows).toHaveLength(2);
  expect(changed.manifest.publication.rows[1].crop).toEqual({
    x: 5,
    y: 12,
    width: 90,
    height: 24,
  });

  await page
    .getByRole("button", { name: "Switch to Chinese", exact: true })
    .click();
  await expect(page.getByLabel("图版标题", { exact: true })).toHaveValue(title);
  await expect(
    page.getByLabel("图版第 2 行：标签", { exact: true }),
  ).toHaveValue(targetLabel);
  await page.getByRole("button", { name: "切换到英文", exact: true }).click();
  await saved(page);
  await page.reload();
  await expect(page.getByLabel("Figure title", { exact: true })).toHaveValue(
    title,
  );
  await expect(
    page.getByLabel("Figure row 2: label", { exact: true }),
  ).toHaveValue(targetLabel);
  await expect(page.getByLabel("Figure row 2: x", { exact: true })).toHaveValue(
    "5",
  );
  expect((await archive(page)).manifest.publication).toEqual(
    changed.manifest.publication,
  );

  const svg = (await downloadBytes(page, "Export figure SVG")).toString("utf8");
  expect(svg).toContain("data:image/png;base64,");
  // A label can wrap across tspans; its literal text and XML safety must survive.
  const figureTexts = await page.evaluate((markup) => {
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    return Array.from(doc.querySelectorAll("text"), (node) => node.textContent);
  }, svg);
  expect(figureTexts).toContain(targetLabel);
  expect(svg).not.toContain("<script>alert(1)</script>");
  const png = decodePng(await downloadBytes(page, "Export figure PNG"));
  expect(png.width).toBeGreaterThan(500);
  expect(png.height).toBeGreaterThan(100);
  let sourceGrayPixels = 0;
  for (let i = 0; i < png.data.length; i += png.channels) {
    if (
      png.data[i] >= 110 &&
      png.data[i] <= 230 &&
      png.data[i] === png.data[i + 1] &&
      png.data[i] === png.data[i + 2]
    )
      sourceGrayPixels++;
  }
  // A white canvas with labels alone cannot satisfy the broad image-area check.
  expect(sourceGrayPixels).toBeGreaterThan(png.width * 30);
  const html = (await downloadBytes(page, "Export source data HTML")).toString(
    "utf8",
  );
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; review");
  expect(html).not.toContain("<script>alert(1)</script>");
  for (const file of files)
    expect(html).toContain(
      createHash("sha256").update(file.buffer).digest("hex"),
    );

  const bundle = unzipSync(
    await downloadBytes(page, "Export complete bundle ZIP"),
  );
  for (const name of [
    "source-data.html",
    "figure.svg",
    "provenance.json",
    "results.csv",
    "statistics.csv",
    "project.realwb.zip",
  ])
    expect(bundle[name], name).toBeDefined();
  const nested = unzipSync(bundle["project.realwb.zip"]);
  const nestedManifest = JSON.parse(strFromU8(nested["manifest.json"]));
  expect(nestedManifest.publication).toEqual(changed.manifest.publication);
  expect(nestedManifest.images).toEqual(before.manifest.images);
  for (const image of nestedManifest.images) {
    const file = files.find((candidate) => candidate.name === image.name)!;
    expect(Buffer.from(nested[image.path])).toEqual(file.buffer);
    expect(image.hash).toBe(
      createHash("sha256").update(file.buffer).digest("hex"),
    );
  }

  await page
    .getByLabel("Figure title", { exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("publication-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByLabel("Figure title", { exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("publication-mobile.png"),
  });
  const width = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport + 1);
  await page.setViewportSize({ width: 1440, height: 1000 });

  const context = await browser.newContext();
  try {
    const destination = await context.newPage();
    await openEnglish(destination, baseURL);
    await destination
      .getByLabel("Import real project archive", { exact: true })
      .setInputFiles({
        name: "publication.realwb.zip",
        mimeType: "application/zip",
        buffer: changed.bytes,
      });
    await destination
      .getByRole("button", { name: "Confirm import", exact: true })
      .click();
    await expect(
      destination.getByLabel("Figure title", { exact: true }),
    ).toHaveValue(title);
    await expect(
      destination.getByLabel("Figure width (mm)", { exact: true }),
    ).toHaveValue("120");
    await expect(
      destination.getByLabel("Figure row 2: label", { exact: true }),
    ).toHaveValue(targetLabel);
    await saved(destination);
    const restored = await archive(destination);
    expect(restored.manifest.publication).toEqual(changed.manifest.publication);
    expect(restored.manifest.images).toEqual(before.manifest.images);
    expect((await downloadBytes(destination, "CSV")).toString("utf8")).toBe(
      resultsBefore,
    );
  } finally {
    await context.close();
  }
  // Keep a readable synthetic example as well as the injection-proof screenshots.
  await page
    .getByLabel("Figure title", { exact: true })
    .fill("WB 条带图版示例");
  await page.getByLabel("Figure row 2: label", { exact: true }).fill("Target");
  await page
    .getByRole("button", { name: "Switch to Chinese", exact: true })
    .click();
  await expect(page.locator(".real-save-status")).toHaveText("已保存到本机");
  await page.locator(".publication-panel").screenshot({
    path: testInfo.outputPath("publication-preview-zh.png"),
  });
  const sourceHtml = (await downloadBytes(page, "导出原始数据 HTML")).toString(
    "utf8",
  );
  await writeFile(
    testInfo.outputPath("publication-source-data.html"),
    sourceHtml,
  );
  const report = await page.context().newPage();
  try {
    await report.setContent(sourceHtml, { waitUntil: "load" });
    await expect(report.locator("section.source")).toHaveCount(2);
    await expect(report.locator("section.source svg image")).toHaveCount(2);
    await expect(report.locator("script")).toHaveCount(0);
    await report.screenshot({
      path: testInfo.outputPath("publication-source-data.png"),
      fullPage: true,
    });
    await report.pdf({
      path: testInfo.outputPath("publication-source-data.pdf"),
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await report.close();
  }
  expect(errors).toEqual([]);
});

/** Only these two audit timestamps legitimately change when editing a layout or exporting twice. */
function statisticsValues(bytes: Uint8Array) {
  const csv = Buffer.from(bytes).toString("utf8");
  expect(csv).toContain(
    '"project_id","project_updated_at_utc","exported_at_utc"',
  );
  const stamps = /^("[^"\r\n]*",)"[0-9T:.\-]+Z","[0-9T:.\-]+Z",/gm;
  expect(csv.match(stamps)?.length).toBeGreaterThan(0);
  return csv.replace(stamps, '$1"<project date>","<export date>",');
}

async function paperChart(page: Page, svg: string) {
  return page.evaluate((markup) => {
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    if (doc.querySelector("parsererror"))
      throw new Error("Invalid exported SVG");
    const viewport = doc.querySelector("svg[data-publication-chart]")!;
    const crop = viewport
      .closest("[data-row-id]")!
      .querySelector("svg:not([data-publication-chart])")!;
    if (
      Number(viewport.getAttribute("x")) <
      Number(crop.getAttribute("x")) + Number(crop.getAttribute("width"))
    )
      throw new Error("The chart overlaps its representative blot row");
    const href = viewport.querySelector("image")!.getAttribute("href") ?? "";
    const prefix = "data:image/svg+xml;base64,";
    if (!href.startsWith(prefix))
      throw new Error("Missing embedded vector chart");
    const raw = Uint8Array.from(atob(href.slice(prefix.length)), (c) =>
      c.charCodeAt(0),
    );
    const chart = new DOMParser().parseFromString(
      new TextDecoder().decode(raw),
      "image/svg+xml",
    );
    const values = Array.from(
      chart.querySelectorAll("circle > title"),
      (title) => {
        const match = /·\s*(NC|Treatment)\s*:\s*([\d.]+)/.exec(
          title.textContent ?? "",
        );
        if (!match)
          throw new Error(
            "Unidentified observation in figure: " + title.textContent,
          );
        return match[1] + ":" + Number(match[2]);
      },
    );
    return {
      values: values.sort(),
      bars: chart.querySelectorAll(".real-mean-bar").length,
      pairs: chart.querySelectorAll("polyline").length,
    };
  }, svg);
}

test("paper figure preserves six pixel-derived observations, chart style, native slide objects and source data on reopening", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  await openEnglish(page);
  await page
    .getByRole("button", {
      name: "Load synthetic pixel-validation example",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  const table = page.locator(".real-result-table tbody tr");
  await expect(table).toHaveCount(6);
  await saved(page);
  // The example explicitly documents its three simulated independent experiments.
  await page
    .getByRole("checkbox", {
      name: /I have checked lane assignments and experiment/,
    })
    .check();
  await page
    .getByRole("checkbox", { name: "Two-sided paired t-test", exact: true })
    .check();
  await saved(page);
  const originalRows = await table.allTextContents();
  const csv = await downloadBytes(page, "CSV");
  const statisticsCsv = statisticsValues(
    await downloadBytes(page, "Statistics CSV"),
  );
  const originalProject = await archive(page);
  const title = "Synthetic WB paper layout";
  const protein = "SYNTHETIC Target";
  await page.getByLabel("Figure title", { exact: true }).fill(title);
  const presentation = page.getByLabel("Figure presentation", { exact: true });
  await presentation.selectOption("paper");
  const target = "SYNTHETIC-target-exp1-8bit.png";
  const reference = "SYNTHETIC-reference-exp1-8bit.png";
  for (const filename of [target, reference]) {
    await page
      .getByLabel("Image to add to figure", { exact: true })
      .selectOption({ label: filename });
    await page
      .getByRole("button", { name: "Add to figure", exact: true })
      .click();
  }
  await page
    .getByLabel("Figure row 1: label", { exact: true })
    .fill("Target X");
  await page
    .getByLabel("Figure row 1: molecular weight", { exact: true })
    .fill("42");
  await page
    .getByLabel("Figure row 2: label", { exact: true })
    .fill("Loading control");
  await page
    .getByLabel("Quantification chart", { exact: true })
    .selectOption(protein);
  const style = page.getByLabel("Chart style", { exact: true });
  const values = [
    "NC:1",
    "NC:1",
    "NC:1",
    "Treatment:0.5",
    "Treatment:0.75",
    "Treatment:1",
  ];
  await style.selectOption("bars");
  await expect(
    page.getByRole("button", { name: "Export figure SVG", exact: true }),
  ).toBeEnabled();
  expect(
    await paperChart(
      page,
      (await downloadBytes(page, "Export figure SVG")).toString("utf8"),
    ),
  ).toEqual({ values, bars: 2, pairs: 0 });
  await style.selectOption("paired");
  await saved(page);
  expect(
    await paperChart(
      page,
      (await downloadBytes(page, "Export figure SVG")).toString("utf8"),
    ),
  ).toEqual({ values, bars: 0, pairs: 3 });

  const bytes = await downloadBytes(page, "Export editable PPTX");
  const pptx = unzipSync(bytes);
  const slideXml = strFromU8(pptx["ppt/slides/slide1.xml"]);
  const native = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
    const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
    return {
      pictures: doc.getElementsByTagNameNS(P, "pic").length,
      labels: Array.from(doc.getElementsByTagNameNS(P, "sp"), (sh) =>
        Array.from(
          sh.getElementsByTagNameNS(A, "t"),
          (t) => t.textContent,
        ).join(""),
      ),
    };
  }, slideXml);
  expect(native.pictures).toBeGreaterThanOrEqual(2);
  // One label can span several native text runs/lines when the selected width is narrow.
  expect(native.labels.length).toBeGreaterThanOrEqual(4);
  const nativeText = native.labels.join("").replace(/\s+/g, "");
  for (const label of ["TargetX", "Loadingcontrol", "42kDa"])
    expect(nativeText).toContain(label);
  expect(await table.allTextContents()).toEqual(originalRows);
  expect(await downloadBytes(page, "CSV")).toEqual(csv);
  expect(statisticsValues(await downloadBytes(page, "Statistics CSV"))).toEqual(
    statisticsCsv,
  );

  const bundle = unzipSync(
    await downloadBytes(page, "Export complete bundle ZIP"),
  );
  expect(Buffer.from(bundle["results.csv"])).toEqual(csv);
  expect(statisticsValues(bundle["statistics.csv"])).toEqual(statisticsCsv);
  expect(await paperChart(page, strFromU8(bundle["figure.svg"]))).toEqual({
    values,
    bars: 0,
    pairs: 3,
  });
  const records = JSON.parse(strFromU8(bundle["provenance.json"]));
  const points = records.statisticsChart.plotted as {
    condition: string;
    fold: number;
    independentUnit: string;
    imageId: string;
    referenceId: string;
  }[];
  expect(
    points.map((point) => point.condition + ":" + point.fold).sort(),
  ).toEqual(values);
  expect(new Set(points.map((point) => point.independentUnit)).size).toBe(3);
  for (const point of points) {
    expect(originalProject.manifest.images).toContainEqual(
      expect.objectContaining({ id: point.imageId, role: "target" }),
    );
    expect(originalProject.manifest.images).toContainEqual(
      expect.objectContaining({ id: point.referenceId, role: "reference" }),
    );
  }
  const nested = unzipSync(bundle["project.realwb.zip"]);
  const manifest = JSON.parse(strFromU8(nested["manifest.json"]));
  expect(manifest.images).toEqual(originalProject.manifest.images);
  expect(manifest.publication).toMatchObject({
    title,
    presentation: "paper",
    chartProtein: protein,
    chartStyle: "paired",
  });
  for (const im of manifest.images) {
    expect(createHash("sha256").update(nested[im.path]).digest("hex")).toBe(
      im.hash,
    );
    expect(JSON.stringify(records)).toContain(im.hash);
    expect(strFromU8(bundle["source-data.html"])).toContain(im.hash);
  }
  const ctx = await browser.newContext();
  try {
    const reopened = await ctx.newPage();
    await openEnglish(reopened, baseURL);
    await reopened
      .getByLabel("Import real project archive", { exact: true })
      .setInputFiles({
        name: "paper.realwb.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(bundle["project.realwb.zip"]),
      });
    await reopened
      .getByRole("button", { name: "Confirm import", exact: true })
      .click();
    await expect(
      reopened.getByLabel("Figure presentation", { exact: true }),
    ).toHaveValue("paper");
    await expect(
      reopened.getByLabel("Chart style", { exact: true }),
    ).toHaveValue("paired");
    await expect(
      reopened.getByLabel("Quantification chart", { exact: true }),
    ).toHaveValue(protein);
    await expect(
      reopened.getByLabel("Figure row 2: label", { exact: true }),
    ).toHaveValue("Loading control");
    expect(
      await paperChart(
        reopened,
        (await downloadBytes(reopened, "Export figure SVG")).toString("utf8"),
      ),
    ).toEqual({ values, bars: 0, pairs: 3 });
    expect(
      statisticsValues(await downloadBytes(reopened, "Statistics CSV")),
    ).toEqual(statisticsCsv);
    expect(await downloadBytes(reopened, "CSV")).toEqual(csv);
  } finally {
    await ctx.close();
  }
});
