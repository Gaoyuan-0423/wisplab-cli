import { expect, test, type Page } from 'playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const sampleName = '合成四级染色-视野01.png';
const width = 192,
  height = 112;
const cells = Array.from({ length: 16 }, (_, i) => ({
  x: 25 + (i % 4) * 47 + (Math.floor(i / 4) % 2 ? 3 : -3),
  y: 17 + Math.floor(i / 4) * 26,
  grade: ((i % 4) + Math.floor(i / 4)) % 4,
}));

async function syntheticCells(page: Page) {
  // Independently project prescribed counterstain and signal ODs into RGB.
  const encoded = await page.evaluate(
    ({ width, height, cells }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      const image = ctx.createImageData(width, height);
      const h = [0.684, 0.696, 0.183],
        d = [0.25, 0.5, 0.85];
      const hNorm = Math.hypot(...h),
        dNorm = Math.hypot(...d);
      const rgb = (counter: number, signal: number) =>
        h.map((v, k) =>
          Math.max(
            0,
            Math.min(
              255,
              Math.round(
                255 *
                  Math.exp(
                    (-Math.log(255) *
                      ((v / hNorm) * counter + (d[k] / dNorm) * signal)) /
                      255,
                  ) -
                  1,
              ),
            ),
          ),
        );
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const nucleus = cells.find(
            (c) => ((x - c.x) / 7) ** 2 + ((y - c.y) / 5) ** 2 <= 1,
          );
          const tone = nucleus
            ? rgb(55, [0, 74, 148, 207][nucleus.grade])
            : [254, 254, 254];
          image.data.set([...tone, 255], 4 * (y * width + x));
        }
      ctx.putImageData(image, 0, 0);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    { width, height, cells },
  );
  return Buffer.from(encoded, 'base64');
}

async function upload(page: Page, name: string, buffer: Buffer) {
  await page
    .locator('.dropzone input[type=file]')
    .setInputFiles({ name, mimeType: 'image/png', buffer });
  await expect(page.locator('.workspace-caption')).toContainText(name);
  await expect(page.locator('.result-overall td').nth(1)).toHaveText(/%$/);
}
async function openReview(page: Page) {
  const panel = page.locator('details.stain-review');
  await expect(panel).toBeVisible();
  if (!(await panel.evaluate((el) => (el as HTMLDetailsElement).open)))
    await panel.locator('summary').click();
  await expect(panel.locator('canvas')).toBeVisible();
  return panel;
}
async function download(page: Page, name: string) {
  const ready = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  const file = await ready;
  return {
    name: file.suggestedFilename(),
    buffer: await readFile((await file.path())!),
  };
}
function nuclearRows(bytes: Buffer) {
  const [header, ...body] = bytes
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.slice(1, -1).split('","'));
  expect(header).toEqual([
    'file',
    'region',
    'working_x',
    'working_y',
    'mean_background_corrected_od',
    'global_threshold',
    'grade',
    'touches_image_border',
  ]);
  return body.map(([file, region, x, y, od, threshold, grade, border]) => ({
    file,
    region,
    x: Number(x),
    y: Number(y),
    od: Number(od),
    threshold: Number(threshold),
    grade: Number(grade),
    border,
  }));
}
type PaintedCanvas = HTMLCanvasElement & { reviewLabels?: string[] };
async function recordPaintedLabels(page: Page) {
  // Canvas text is rasterized. Observe the real draw calls to verify the channel captions in every preset.
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (
      ...args: Parameters<typeof original>
    ) {
      const canvas = this.canvas as PaintedCanvas;
      if (canvas.closest('.stain-review')) {
        if (args[2] === 29) canvas.reviewLabels = [];
        canvas.reviewLabels?.push(args[0]);
      }
      return original.apply(this, args);
    };
  });
}
async function reviewLabels(page: Page) {
  return page
    .locator('.stain-review canvas')
    .evaluate((node) => (node as PaintedCanvas).reviewLabels ?? []);
}

test('four review panels preserve stain channels, nuclear grades, ROI coordinates and exported records', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1460, height: 1740 });
  await recordPaintedLabels(page);
  await page.goto('/?lang=zh');
  const original = await syntheticCells(page);
  await upload(page, sampleName, original);
  await page.getByRole('button', { name: '手动', exact: true }).click();
  const panel = await openReview(page);
  await expect
    .poll(() => reviewLabels(page))
    .toEqual(
      expect.arrayContaining([
        '原图（工作分辨率）',
        '苏木精',
        'DAB（已扣背景）',
        '阳性面积掩膜',
      ]),
    );
  await expect(panel).toContainText('0 = 4 / 1+ = 4 / 2+ = 4 / 3+ = 4');
  await expect(panel).toContainText('H-score 150.0');

  const samplePreview = async () =>
    panel.locator('canvas').evaluate(
      (el, { width, height, cells }) => {
        const canvas = el as HTMLCanvasElement;
        const ctx = canvas.getContext('2d')!;
        const scale = Math.min(650 / width, 480 / height),
          w = Math.round(width * scale),
          h = Math.round(height * scale);
        return cells.slice(0, 4).map((c) =>
          [0, 1, 2, 3].map((panel) => {
            const x =
              (panel % 2) * 680 +
              Math.floor((680 - w) / 2) +
              Math.floor(((c.x + 0.5) * w) / width);
            const y =
              98 +
              Math.floor(panel / 2) * (h + 52) +
              Math.floor(((c.y + 0.5) * h) / height);
            return Array.from(ctx.getImageData(x, y, 1, 1).data).slice(0, 3);
          }),
        );
      },
      { width, height, cells },
    );
  const area = await samplePreview();
  expect(area[0][3]).toEqual(area[0][0]);
  expect(area[1][3]).not.toEqual(area[1][0]);
  for (const point of area) {
    for (const k of [1, 2]) expect(new Set(point[k]).size).toBe(1);
    expect(point[0][0]).not.toBe(point[0][2]);
  }
  const grayscale = area.map((point) => point[2][0]);
  expect(grayscale).toEqual([...grayscale].sort((a, b) => b - a));
  expect(new Set(grayscale).size).toBe(4);
  // Compare the first RGB panel directly against decoded source pixels.
  const raw = await page.evaluate(
    async ({ base64, cells }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      return cells
        .slice(0, 4)
        .map((c) =>
          Array.from(ctx.getImageData(c.x, c.y, 1, 1).data).slice(0, 3),
        );
    },
    { base64: original.toString('base64'), cells },
  );
  expect(area.map((point) => point[0])).toEqual(raw);
  await panel.screenshot({ path: info.outputPath('IHC-阳性面积复核页面.png') });
  await page.getByLabel('叠加内容').selectOption('grades');
  await expect.poll(() => reviewLabels(page)).toContain('核中心与强度等级');
  const grades = await samplePreview();
  expect(grades.map((point) => point.slice(0, 3))).toEqual(
    area.map((point) => point.slice(0, 3)),
  );
  expect(grades.map((point) => point[3])).toEqual([
    [0, 113, 170],
    [232, 197, 71],
    [238, 129, 53],
    [171, 36, 73],
  ]);
  const csv = await download(page, '导出逐核 CSV');
  const records = nuclearRows(csv.buffer);
  expect(records).toHaveLength(16);
  for (const { file, region, x, y, od, threshold, grade, border } of records) {
    const cell = cells.find((c) => c.x === x && c.y === y);
    expect(cell).toBeDefined();
    expect(grade).toBe(cell!.grade);
    expect(od).toBeCloseTo([0, 74, 148, 207][grade], -1);
    expect([file, region, threshold, border]).toEqual([
      sampleName,
      '整图',
      40,
      'false',
    ]);
  }
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({ path: info.outputPath('IHC-四联复核页面.png') });
  await writeFile(info.outputPath('IHC-逐核数据.csv'), csv.buffer);
  await writeFile(info.outputPath('IHC-合成原图.png'), original);
  await writeFile(
    info.outputPath('IHC-四联复核图.png'),
    (await download(page, '导出复核图 PNG')).buffer,
  );
  await panel.locator('summary').click();
  await page.getByRole('button', { name: '框选 ROI', exact: true }).click();
  const canvas = page.locator('canvas.canvas-main');
  await canvas.scrollIntoViewIfNeeded();
  const bounds = (await canvas.boundingBox())!;
  const side = Math.min(bounds.width, bounds.height) * 0.15;
  const cx = bounds.x + bounds.width / 2,
    cy = bounds.y + bounds.height / 2;
  await page.mouse.move(cx - side, cy - side);
  await page.mouse.down();
  await page.mouse.move(cx + side, cy + side, { steps: 5 });
  await page.mouse.up();
  await expect(
    page.getByRole('cell', { name: 'ROI 1', exact: true }),
  ).toBeVisible();
  await openReview(page);
  await page.getByLabel('复核区域').selectOption({ label: 'ROI 1' });
  const roi = nuclearRows((await download(page, '导出逐核 CSV')).buffer);
  expect(roi.length).toBeGreaterThan(0);
  expect(roi.length).toBeLessThan(records.length);
  const coordinates = (await reviewLabels(page))
    .map((text) =>
      /^ROI 1\s+·\s+x=(\d+), y=(\d+)\s+·\s+(\d+) × (\d+) px$/.exec(text),
    )
    .find(Boolean);
  expect(coordinates).toBeTruthy();
  const [x, y, w, h] = coordinates!.slice(1).map(Number);
  expect(roi).toEqual(
    records
      .filter(
        (row) => row.x >= x && row.y >= y && row.x < x + w && row.y < y + h,
      )
      .map((row) => ({ ...row, region: 'ROI 1' })),
  );
  for (const [button, signal, stain] of [
    ['H&E 苏木精-伊红', '伊红', '苏木精'],
    ['Masson 三色', '苯胺蓝', '苏木精'],
  ]) {
    if (button.startsWith('H&E'))
      await page
        .getByRole('button', { name: '常规与特殊染色', exact: true })
        .click();
    await page.getByRole('button', { name: button, exact: true }).click();
    await openReview(page);
    await expect
      .poll(() => reviewLabels(page))
      .toEqual(
        expect.arrayContaining([
          stain,
          signal + '（已扣背景）',
          '阳性面积掩膜',
        ]),
      );
    await expect(
      page.getByRole('button', { name: '导出逐核 CSV', exact: true }),
    ).toHaveCount(0);
  }
});

test('two fields with the same specimen id contribute one independent sample after archive restore', async ({
  page,
  browser,
}, info) => {
  await page.goto('/?lang=zh');
  const original = await syntheticCells(page);
  for (const name of [sampleName, '合成四级染色-视野02.png']) {
    await upload(page, name, original);
    await page.getByRole('button', { name: '加入样本', exact: true }).click();
  }
  await page.getByLabel('统计单位').selectOption('specimen');
  const fields = page.getByRole('textbox', { name: /生物样本编号/ });
  await expect(fields).toHaveCount(2);
  await fields.nth(0).fill('S-01');
  await fields.nth(1).fill('S-02');
  await expect(page.getByText(/每个样本贡献一个值/)).toContainText('n = 2');
  await fields.nth(1).fill('S-01');
  await expect(page.getByText(/每个样本贡献一个值/)).toContainText('n = 1');
  await page.getByRole('button', { name: '本地项目', exact: true }).click();
  const archive = await download(page, '下载当前项目');
  await writeFile(
    info.outputPath(
      'IHC-双视野单样本.' + archive.name.split('.').slice(1).join('.'),
    ),
    archive.buffer,
  );
  const fresh = await browser.newContext({
    baseURL: new URL(page.url()).origin,
  });
  try {
    const restored = await fresh.newPage();
    await restored.goto('/?lang=zh');
    restored.on('dialog', (dialog) => dialog.accept());
    await restored
      .getByRole('button', { name: '本地项目', exact: true })
      .click();
    await restored.getByLabel('选择本地项目', { exact: true }).setInputFiles({
      name: archive.name,
      mimeType: 'application/zip',
      buffer: archive.buffer,
    });
    await expect(
      restored.getByText('项目已打开。', { exact: true }),
    ).toBeVisible();
    await restored.keyboard.press('Escape');
    await expect(restored.getByLabel('统计单位')).toHaveValue('specimen');
    const restoredIds = restored.getByRole('textbox', { name: /生物样本编号/ });
    await expect(restoredIds).toHaveCount(2);
    await expect(restoredIds.nth(0)).toHaveValue('S-01');
    await expect(restoredIds.nth(1)).toHaveValue('S-01');
    await expect(restored.getByText(/每个样本贡献一个值/)).toContainText(
      'n = 1',
    );
  } finally {
    await fresh.close();
  }
});

test('a saved negative control is invalidated and recalibrated on stain, background, false-positive rate and vector edits', async ({
  page,
}) => {
  await page.goto('/?lang=zh');
  await upload(page, sampleName, await syntheticCells(page));
  const controlName = '已知色阶-阴性对照.png';
  const control = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 20;
    const ctx = canvas.getContext('2d')!;
    for (let x = 0; x < 100; x++) {
      const levels = [
        249 - Math.floor((7 * x) / 5),
        244 - Math.floor((41 * x) / 20),
        242 - Math.floor((19 * x) / 10),
      ];
      ctx.fillStyle = 'rgb(' + levels.join(',') + ')';
      ctx.fillRect(x, 0, 1, 20);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const calibrated = page
    .locator('.control-block p')
    .filter({ hasText: /已标定：阈值/ });
  const reuse = page.getByRole('button', {
    name: '用当前设置重新标定 · ' + controlName,
    exact: true,
  });
  async function hasThreshold(value: number) {
    await expect(calibrated).toContainText(
      '已标定：阈值 ' + value + '（来自 ' + controlName + '）',
    );
    await expect(reuse).toHaveCount(0);
  }
  async function recalibrate(value: number) {
    await expect(calibrated).toHaveCount(0);
    await expect(reuse).toBeVisible();
    await reuse.click();
    await hasThreshold(value);
  }
  // Reference values from independent NumPy least squares on the 100 equally weighted RGB
  // columns and direct ordered quantiles. No workbench calibration code supplies these numbers.
  await page.getByRole('button', { name: '对照片', exact: true }).click();
  await page
    .getByLabel('对照片图像', { exact: true })
    .setInputFiles({
      name: controlName,
      mimeType: 'image/png',
      buffer: Buffer.from(control, 'base64'),
    });
  await hasThreshold(76); // H-DAB, 5th percentile background, FP=0.001.
  await page
    .getByRole('button', { name: '常规与特殊染色', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'H&E 苏木精-伊红', exact: true })
    .click();
  await recalibrate(30); // H&E with the same stored control and quantile policy.
  await page.getByLabel('背景百分位', { exact: true }).fill('25');
  await recalibrate(29);
  await page.getByLabel('允许假阳率', { exact: true }).fill('0.2');
  await recalibrate(12);
  await page.getByText('高级：染色向量微调', { exact: true }).click();
  await page
    .getByLabel('第二染色（伊红） R 向量', { exact: true })
    .fill('0.35');
  await recalibrate(6);
  await page.getByRole('button', { name: '恢复预设向量', exact: true }).click();
  await recalibrate(12);
});
