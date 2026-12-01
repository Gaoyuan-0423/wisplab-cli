import { test, expect } from 'playwright/test';
import { readFile } from 'node:fs/promises';

test('multiplex plate heatmap shares cross-plate colors and never changes exclusions', async ({ page }) => {
  await page.goto('/?lang=en');
  const header = 'Well Position,Sample Name,Target Name,Cq Mean\n';
  await page.setInputFiles('input[type=file]', [
    {
      name: 'plate-a.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        header + 'A1,Control,X,21.12345\nA1,Control,Y,16\nA2,NTC,X,Undetermined\nA3,Test,X,26\n',
      ),
    },
    {
      name: 'plate-b.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(header + 'A1,Treat,X,31\nA2,Treat,X,26\n'),
    },
  ]);
  await page.getByRole('button', { name: 'Next: plate & settings →', exact: true }).click();
  const grid = page.locator('table.plate');
  const layoutWell = grid.nth(0).locator('td.well').first();
  await expect(layoutWell).toHaveAttribute('title', /Control · X/);
  await expect(layoutWell).toHaveAttribute('title', /Control · Y/);
  await layoutWell.click();
  await page.getByRole('button', { name: 'Raw Cq heatmap', exact: true }).click();
  await page.getByLabel('Heatmap target').selectOption('X');
  const first = grid.nth(0).locator('td.heat-cell').first();
  await expect(first).toContainText('21.12345');
  await expect(first).toContainText('Excluded');
  await first.click();
  await expect(first).toContainText('Excluded');
  await expect(grid.nth(0)).toContainText('Undetected or missing Cq');
  await expect(grid.nth(0)).toContainText('NTC');
  const colorA = await grid
    .nth(0)
    .locator('.cq-reading')
    .last()
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  const colorB = await grid
    .nth(1)
    .locator('.cq-reading')
    .last()
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(colorA).toBe(colorB);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export wells for this target (CSV)' }).click();
  const csv = await readFile((await (await dl).path())!, 'utf8');
  expect(csv).toContain('Control,X,21.12345,1,1,0,0');
  expect(csv).not.toContain(',Y,');
  await page.getByLabel('Heatmap target').selectOption('Y');
  await expect(first).toContainText('16');
  await page.getByRole('button', { name: 'Well layout', exact: true }).click();
  await expect(layoutWell).toHaveClass(/excluded/);
});
