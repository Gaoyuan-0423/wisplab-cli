import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { decode, encode } from "fast-png";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";

test("compares native cropped exposures, selects one complete source and restores it", async ({
  page,
}) => {
  const files = unzipSync(
    await readFile("public/examples/real/example.realwb.zip"),
  );
  const manifest = JSON.parse(strFromU8(files["manifest.json"])),
    baseline = manifest.images[0];
  const extra = structuredClone(baseline);
  extra.id = "technical-exposure";
  extra.name = "technical-exposure.png";
  extra.path = "originals/" + extra.id + ".png";
  extra.exposure = "5s";
  const im = decode(files[baseline.path]),
    band = extra.regions[0].band;
  im.data[band.y * im.width + band.x] = 0;
  const bytes = encode(im);
  extra.hash = createHash("sha256").update(bytes).digest("hex");
  files[extra.path] = bytes;
  manifest.images.push(extra);
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  await page.goto("/?lang=en#real");
  await page
    .getByLabel("Import real project archive", { exact: true })
    .setInputFiles({
      name: "exposures.realwb.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(files)),
    });
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  const box = page.locator(".wb-exposure-review");
  await box.locator("summary").click();
  await expect(box.getByRole("article")).toHaveCount(2);
  await expect(box.locator(".wb-profile svg polyline")).toHaveCount(3);
  const candidate = box.getByRole("article").filter({ hasText: extra.name });
  await expect(candidate.getByRole("table")).toContainText("0.063%");
  const select = candidate.getByRole("button", {
    name: /Use as source for all lanes/,
  });
  const common = box.getByRole("checkbox", { name: /Images are aligned/ });
  await common.check();
  await expect(select).toBeDisabled();
  await common.uncheck();
  await select.click();
  await expect(candidate).toContainText("Selected source");
  const download = page.waitForEvent("download");
  await box.getByRole("button", { name: "Export lane profile CSV" }).click();
  const csv = await readFile((await (await download).path())!, "utf8");
  expect(csv).toContain(baseline.hash);
  await expect(page.locator(".real-save-status")).toHaveText("Saved locally");
  await page.reload();
  await box.locator("summary").click();
  await expect(candidate).toContainText("Selected source");
});
