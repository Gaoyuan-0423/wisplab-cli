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
  await expect(page.getByLabel('Match physical scale across fields')).toBeDisabled();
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
    await page.getByLabel('Verified calibration (µm/px)').fill(i < 3 ? '0.5' : '1');
    await page.getByLabel('Comparable acquisition series').fill('Green series');
    if (!i) await page.getByLabel('Manual focus assessment').selectOption('suspect');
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
  expect(report.fields[0].details).toMatchObject({focusBatch:'Green series',focusReview:'suspect',focusPeerCount:2});
  expect(report.fields[0].details.focusSharpness).toBeGreaterThan(0);
  expect(report.groups.map((g: {n:number})=>g.n)).toEqual([3,3]);
  async function save(label: RegExp, file: string) {
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name:label }).click();
    const path = info.outputPath(file);
    await (await downloaded).saveAs(path);
    return readFile(path);
  }
  const excel = XLSX.read(await save(/Export Excel/i, 'IF-intensity.xlsx'));
  expect(excel.Sheets['Samples']['A7']).toBeTruthy();
  const fieldRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(excel.Sheets.Fields);
  expect(fieldRows[0]['Manual focus review']).toBe('Reviewed: possibly blurred');
  expect(fieldRows[0]['Other comparable fields']).toBe(2);
  expect(strFromU8(await save(/Export chart SVG/i, 'IF-statistics.svg'))).toContain('Treatment');
  await save(/Export chart PNG/i, 'IF-statistics.png');
  await statistics.getByText('Other formats', { exact:true }).click();
  expect(strFromU8(await save(/Export Prism data project/i, 'IF-intensity.pzfx'))).toContain('Treatment');
  const figure = page.getByRole('region', { name:'IF figure layout' });
  await expect(figure.getByText('Include sample chart')).toBeVisible();
  await figure.getByLabel('Match physical scale across fields').check();
  await figure.getByLabel('Physical width (µm)').fill('2000');
  await expect(figure.getByRole('button',{name:'Prepare figure preview'})).toBeDisabled();
  await figure.getByLabel('Physical width (µm)').fill('40');
  await figure.getByLabel('Physical height (µm)').fill('30');
  await figure.getByLabel('Shared display white (% of full range)').fill('70');
  for (const index of [0, 3]) {
    const edit = figure.getByRole('button', {name:'Crop & scale'}).nth(index);
    await edit.click();
    const source = figure.getByRole('img', {name:'Source image and crop'});
    const bounds = await source.boundingBox();
    await source.click({position:{x:bounds!.width * 71/150, y:bounds!.height * 23/100}});
    await edit.click();
  }

  await figure.getByRole('button', { name:'Prepare figure preview' }).click();
  const slides = unzipSync(await save(/Export editable PPTX/i, 'IF-figure.pptx'));
  const slide = strFromU8(slides['ppt/slides/slide1.xml']);
  expect((slide.match(/<p:pic>/g) ?? []).length).toBeGreaterThanOrEqual(7);
  const notes = strFromU8(slides['ppt/notesSlides/notesSlide1.xml']);
  expect(notes).toContain('physicalWindowUm');
  expect(notes).toContain('layoutPixelsPerMicrometer'); expect(notes).toContain('actualWidthUm');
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
  })).toBe(1);
  await page.reload();
  await expect(page.getByLabel('Current field')).toBeVisible();
  await expect(page.getByText(/6 candidate nuclei/)).toBeVisible();
  await expect(page.getByLabel('Outcome')).toHaveValue('correctedMean');
  await expect(page.getByLabel('Comparable acquisition series')).toHaveValue('Green series');
  await expect(page.getByLabel('Manual focus assessment')).toHaveValue('suspect');
  await expect(page.getByLabel('Match physical scale across fields')).toBeChecked();
  await expect(page.getByLabel('Physical width (µm)')).toHaveValue('40');
  await expect(page.getByRole('region', { name:'Sample statistics' }).getByRole('checkbox')).toBeChecked();
  expect(errors).toEqual([]);
});
