import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import * as XLSX from 'xlsx';
import { syntheticIfField } from './fixture.ts';

test('raw IF through the workbench: review pixels, independent samples, XLSX, PZFX and editable slides', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const files = Array.from({ length: 6 }, (_, i) => ({ name: 'F0' + (i + 1) + '.png', mimeType: 'image/png', buffer: syntheticIfField(i).buffer }));
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: /IF Immunofluorescence/i }).click();
  await page.getByRole('button', { name: 'Intensity, statistics and figures' }).click();
  await page.getByLabel(/Import target images/).setInputFiles(files);
  await expect(page.getByLabel('Current field')).toBeVisible();
  for (let i = 0; i < files.length; i++) {
    await page.getByLabel('Current field').selectOption({ index: i });
    await page.getByLabel('Group', { exact:true }).fill(i < 3 ? 'Control' : 'Treatment');
    await page.getByLabel('Independent sample ID').fill((i < 3 ? 'C' : 'T') + (1 + i % 3));
    await page.getByLabel('Well ID').fill('01');
    await page.getByLabel('Background region (x, y, width, height)').fill('0,0,4,4');
    await page.getByRole('button', { name:'Add region' }).click();
    await page.getByLabel('Nuclear count source').selectOption('channel');
    await expect(page.getByText(/6 candidate nuclei/)).toBeVisible();
    await page.getByLabel(/Nuclear mask reviewed/).check();
    await page.getByLabel('Verified calibration (µm/px)').fill('0.5');
  }
  const statistics = page.getByRole('region', { name:'Sample statistics' });
  await statistics.getByLabel('Outcome').selectOption('correctedMean');
  await statistics.getByRole('checkbox').check();
  await expect(statistics.getByRole('row').filter({hasText:'Treatment'}).first()).toContainText('3');
  const report = await page.evaluate(() => (window as any).__pathologyAPI.getReportJson().report);
  expect(report.comparisons).toHaveLength(1);
  expect(report.comparisons[0].p).toBeGreaterThan(0);
  expect(report.fields[0].values.correctedMean).toBeCloseTo(syntheticIfField(0).mean - syntheticIfField(0).background, 10);
  expect(report.fields[0].details.nucleiCount).toBe(6);
  async function save(label: RegExp, file: string) {
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name:label }).click();
    const path = info.outputPath(file);
    await (await downloaded).saveAs(path);
    return readFile(path);
  }
  const excel = XLSX.read(await save(/Export Excel/i, 'IF-intensity.xlsx'));
  expect(excel.Sheets['Samples']['A7']).toBeTruthy();
  expect(strFromU8(await save(/Export chart SVG/i, 'IF-statistics.svg'))).toContain('Treatment');
  await save(/Export chart PNG/i, 'IF-statistics.png');
  await statistics.getByText('Other formats', { exact:true }).click();
  expect(strFromU8(await save(/Export Prism data project/i, 'IF-intensity.pzfx'))).toContain('Treatment');
  const figure = page.getByRole('region', { name:'IF figure layout' });
  await expect(figure.getByText('Include sample chart')).toBeVisible();
  await figure.getByRole('button', { name:'Prepare figure preview' }).click();
  const slides = unzipSync(await save(/Export editable PPTX/i, 'IF-figure.pptx'));
  const slide = strFromU8(slides['ppt/slides/slide1.xml']);
  expect((slide.match(/<p:pic>/g) ?? []).length).toBeGreaterThanOrEqual(7);
  expect(slide).toContain('Control'); expect(slide).toContain('Treatment'); expect(slide).toContain('µm');
  await save(/Export page PNG/i, 'IF-figure.png');
  // Wait for the app's existing IndexedDB autosave, then re-open the IF workspace.
  await expect.poll(async () => page.evaluate(async () => {
    const project = await new Promise<any>((resolve, reject) => {
      const open = indexedDB.open('keyval-store');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const req = db.transaction('keyval').objectStore('keyval').get('pathology-workbench:project:v1');
        req.onsuccess = () => { db.close(); resolve(req.result); };
        req.onerror = () => { db.close(); reject(req.error); };
      };
    });
    return project?.ifFields?.at(-1)?.mpp;
  })).toBe(0.5);
  await page.reload();
  await expect(page.getByLabel('Current field')).toBeVisible();
  await expect(page.getByText(/6 candidate nuclei/)).toBeVisible();
  await expect(page.getByLabel('Outcome')).toHaveValue('correctedMean');
  await expect(page.getByRole('region', { name:'Sample statistics' }).getByRole('checkbox')).toBeChecked();
  expect(errors).toEqual([]);
});
