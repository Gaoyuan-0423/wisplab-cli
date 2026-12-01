import type { RawIntensityImage } from './if-intensity.ts';

type Language = 'en' | 'zh';
type Channel = { image: RawIntensityImage; channel: 0 | 1 | 2; source?: string };
export interface IfFigureField {
  id: string;
  group: string;
  sample: string;
  well?: string;
  field: string;
  target: Channel;
  nuclei?: Channel;
  mpp?: number;
  value?: number;
}
export interface FigureRect { x: number; y: number; width: number; height: number }
export interface IfFigureSettings {
  selection: Record<string, boolean>;
  crops: Record<string, FigureRect>;
  white: string;
  withChart: boolean;
  physicalCrop?: { widthUm: string; heightUm: string; centers?: Record<string, { x: number; y: number }> };

}
export const defaultIfFigureSettings: IfFigureSettings = { selection: {}, crops: {}, white: '100', withChart: true };
export interface IfFigureChart { png: string; width: number; height: number; label: string }
export type IfFigureView = 'source' | 'target' | 'nuclei' | 'merge';
export const figurePageSize = { width: 1200, height: 690, rows: 3 };

export function fullField(field: IfFigureField): FigureRect {
  return { x: 0, y: 0, width: field.target.image.width, height: field.target.image.height };
}

export function defaultFigureSelection(fields: IfFigureField[]): string[] {
  const grouped = new Map<string, IfFigureField[]>();
  for (const field of fields) {
    const group = grouped.get(field.group) ?? [];
    group.push(field);
    grouped.set(field.group, group);
  }
  return Array.from(grouped.values(), group => {
    const measured = group.filter(field => Number.isFinite(field.value)).sort((a, b) => a.value! - b.value!);
    // For an even count the two central values are equally close to the median.
    return (measured[Math.floor((measured.length - 1) / 2)] ?? group[0]).id;
  });
}

function validateCrop(crop: FigureRect, width: number, height: number): void {
  if (!Object.values(crop).every(Number.isInteger) || crop.x < 0 || crop.y < 0 ||
      crop.width < 1 || crop.height < 1 || crop.x + crop.width > width || crop.y + crop.height > height) {
    throw new Error('ROI 超出原图范围 / ROI outside the source image');
  }
}

export function calibratedCrop(field: IfFigureField, widthUm: number, heightUm: number, anchor: {x: number; y: number}): FigureRect {
  const extent = fullField(field);
  const mpp = field.mpp;
  if (!mpp || !Number.isFinite(mpp) || mpp <= 0) throw Error('所选视野需要已知标定 / Every selected field needs verified calibration');
  if (![widthUm, heightUm].every(value => Number.isFinite(value) && value >= mpp)) {
    throw Error('物理范围须至少覆盖每个视野的一个像素 / The physical window must cover at least one pixel in each field');
  }
  if (widthUm > extent.width * mpp || heightUm > extent.height * mpp) {
    throw Error('物理范围超出所选视野 / The physical window exceeds a selected field');
  }
  const width = Math.round(widthUm / mpp), height = Math.round(heightUm / mpp);
  return { width, height, x: Math.max(0, Math.min(extent.width - width, Math.round(anchor.x - width / 2))),
    y: Math.max(0, Math.min(extent.height - height, Math.round(anchor.y - height / 2))) };
}

/** Linear display mapping. All channels in all selected fields use the same fraction of their native range. */
export function renderIfFigurePixels(field: IfFigureField, view: IfFigureView, crop: FigureRect, whiteFraction: number, maxSide = 1200) {
  const { target, nuclei } = field;
  validateCrop(crop, target.image.width, target.image.height);
  if (!(whiteFraction > 0 && whiteFraction <= 1) || !Number.isSafeInteger(maxSide) || maxSide < 1) throw new Error('显示范围无效 / Invalid display limits');
  if ((view === 'nuclei' || view === 'merge') && !nuclei) throw new Error('缺少配对核通道 / Missing paired nuclear channel');
  if (nuclei && (nuclei.image.width !== target.image.width || nuclei.image.height !== target.image.height)) throw new Error('配对图像尺寸不一致 / Paired dimensions differ');
  for (const plane of nuclei ? [target, nuclei] : [target]) {
    if (!Number.isInteger(plane.channel) || plane.channel < 0 || plane.channel >= plane.image.channels) throw new Error('通道不存在 / Missing channel');
  }
  const factor = Math.min(1, maxSide / Math.max(crop.width, crop.height));
  const width = Math.max(1, Math.round(crop.width * factor));
  const height = Math.max(1, Math.round(crop.height * factor));
  const rgba = new Uint8ClampedArray(width * height * 4);
  const a = target.image;
  const b = nuclei?.image;
  const targetScale = 255 / (((2 ** a.bitDepth) - 1) * whiteFraction);
  const nuclearScale = b ? 255 / (((2 ** b.bitDepth) - 1) * whiteFraction) : 0;
  for (let y = 0; y < height; y++) {
    const y0 = crop.y + Math.floor(y * crop.height / height);
    const y1 = crop.y + Math.floor((y + 1) * crop.height / height);
    for (let x = 0; x < width; x++) {
      const x0 = crop.x + Math.floor(x * crop.width / width);
      const x1 = crop.x + Math.floor((x + 1) * crop.width / width);
      const count = (y1 - y0) * (x1 - x0);
      let r = 0, g = 0, blue = 0;
      for (let sy = y0; sy < y1; sy++) {
        let p = sy * a.width + x0;
        for (let sx = x0; sx < x1; sx++, p++) {
          const offset = p * a.channels;
          if (view === 'source') {
            r += a.data[offset];
            g += a.data[offset + (a.channels === 3 ? 1 : 0)];
            blue += a.data[offset + (a.channels === 3 ? 2 : 0)];
          } else {
            if (view !== 'nuclei') g += a.data[offset + target.channel];
            if (view !== 'target' && nuclei && b) blue += b.data[p * b.channels + nuclei.channel];
          }
        }
      }
      const i = (y * width + x) * 4;
      rgba[i] = r * targetScale / count;
      rgba[i + 1] = g * targetScale / count;
      rgba[i + 2] = blue * (view === 'source' ? targetScale : nuclearScale) / count;
      rgba[i + 3] = 255;
    }
  }
  return { width, height, rgba };
}

export function figureScaleBar(imageWidth: number, mpp?: number) {
  if (!mpp || !Number.isFinite(mpp) || mpp <= 0) return undefined;
  const maxUm = imageWidth * mpp * 0.27;
  const decade = 10 ** Math.floor(Math.log10(maxUm));
  const lengthUm = ([5, 2, 1].find(coefficient => coefficient * decade <= maxUm) ?? 1) * decade;
  return { lengthUm: Number(lengthUm.toPrecision(6)), widthFraction: lengthUm / (imageWidth * mpp) };
}

export interface IfFigureRow {
  field: IfFigureField;
  crop: FigureRect;
  mpp?: number;
  images: Partial<Record<IfFigureView, string>>;
}
interface TextObject extends FigureRect { kind: 'text'; text: string; size: number; bold?: boolean; color?: string; centered?: boolean }
interface ImageObject extends FigureRect { kind: 'image'; png: string; alt: string }
interface BarObject extends FigureRect { kind: 'bar' }
export type FigureObject = TextObject | ImageObject | BarObject;
export interface FigurePage { width: number; height: number; objects: FigureObject[]; notes: string }

function fit(rect: FigureRect, width: number, height: number): FigureRect {
  const scale = Math.min(rect.width / width, rect.height / height);
  const w = width * scale, h = height * scale;
  return { x: rect.x + (rect.width - w) / 2, y: rect.y + (rect.height - h) / 2, width: w, height: h };
}

/** A single geometry drives both the PNG preview and editable PowerPoint objects. */
export function layoutIfFigure(rows: IfFigureRow[], lang: Language, whiteFraction: number, chart?: IfFigureChart, physical?: {widthUm: number; heightUm: number}): FigurePage[] {
  const zh = lang === 'zh';
  const hasPair = rows.some(row => row.field.nuclei);
  const columns = hasPair ? ['target', 'nuclei', 'merge'] as const : ['target'] as const;
  const titles = { target: zh ? '目标通道' : 'Target', nuclei: zh ? '核通道' : 'Nuclei', merge: zh ? '合并' : 'Merge' };
  if (!rows.length) return [];
  const pages: FigurePage[] = [];
  const left = 178, top = 59, gap = 12;
  const right = chart ? 842 : figurePageSize.width - 25;
  const cw = (right - left - (columns.length - 1) * gap) / columns.length;
  const maxRows = Math.min(rows.length, figurePageSize.rows);
  const chartWidth = figurePageSize.width - right - 36;
  const chartHeight = chart ? Math.min(365, chartWidth * chart.height / chart.width) : 0;
  const maxRowHeight = (figurePageSize.height - top - 18 - (maxRows - 1) * gap) / maxRows;
  const idealRowHeight = rows.reduce((height, row) => Math.max(height, cw * row.crop.height / row.crop.width), Math.max(90, chartHeight / maxRows));
  const rh = Math.min(idealRowHeight, maxRowHeight, 397);
  // Pixel rounding can give slightly different physical extents. Place the
  // cropped pixels at one shared layout-pixels/µm ratio, including across pages.
  if (physical) for (const row of rows) {
    if (!row.mpp || row.mpp !== row.field.mpp) throw Error('缺少一致的标定 / Missing consistent calibration');
    const expected = calibratedCrop(row.field, physical.widthUm, physical.heightUm, row.crop);
    if (expected.width !== row.crop.width || expected.height !== row.crop.height) throw Error('物理范围与裁剪不符 / Inconsistent physical window');
  }
  const pxPerUm = physical ? Math.min(...rows.map(row => Math.min(cw / (row.crop.width * row.mpp!), rh / (row.crop.height * row.mpp!)))) : null;
  const sharedBar = physical ? figureScaleBar(Math.min(...rows.map(row => row.crop.width * row.mpp!)), 1) : undefined;
  const rowBlock = maxRows * rh + (maxRows - 1) * gap;
  const pageHeight = Math.ceil(top + rowBlock + 18);
  for (let start = 0; start < rows.length; start += figurePageSize.rows) {
    const chunk = rows.slice(start, start + figurePageSize.rows);
    const objects: FigureObject[] = [];
    const notes = [zh ? 'IF 代表图' : 'IF representative fields', (zh ? '显示上限（满量程百分比） ' : 'Display white (% of native range) ') + Number((100 * whiteFraction).toFixed(4)), zh ? '显示伪色：目标为绿，核为蓝。' : 'Display colors: target green, nuclei blue.'];
    if (physical) notes.push(JSON.stringify({ physicalWindowUm: physical, layoutPixelsPerMicrometer: pxPerUm, calibration: 'user-verified square source pixels' }));
    columns.forEach((col, j) => objects.push({ kind: 'text', text: titles[col], size: 23, bold: true, centered: true,
      x: left + j * (cw + gap), y: 14, width: cw, height: 36 }));
    chunk.forEach(({ field, crop, mpp, images }, i) => {
      const y = top + i * (rh + gap);
      const labels = [field.group, [field.sample, field.well].filter(Boolean).join(' / '), field.field].filter(Boolean);
      labels.forEach((label, idx) => objects.push({ kind: 'text', text: label, size: idx === 0 ? 21 : 16, bold: idx === 0,
        x: 20, y: y + rh / 2 - labels.length * 15 + idx * 30, width: left - 37, height: 30 }));
      notes.push(JSON.stringify({ id: field.id, group: field.group, sample: field.sample, well: field.well, field: field.field,
        target: { file: field.target.source, channelIndex0: field.target.channel, bits: field.target.image.bitDepth },
        nuclei: field.nuclei && { file: field.nuclei.source, channelIndex0: field.nuclei.channel, bits: field.nuclei.image.bitDepth },
        sourceWidth: field.target.image.width, sourceHeight: field.target.image.height, selectedMetricValue: field.value ?? null, roi: crop, micrometersPerPixel: mpp ?? null, ...(physical && mpp ? {actualWidthUm: crop.width * mpp, actualHeightUm: crop.height * mpp} : {}) }));
      columns.forEach((col, j) => {
        const png = images[col];
        if (!png) return;
        const cellX = left + j * (cw + gap);
        const displayW = pxPerUm && mpp ? crop.width * mpp * pxPerUm : 0;
        const displayH = pxPerUm && mpp ? crop.height * mpp * pxPerUm : 0;
        const rect = pxPerUm ? {x: cellX + (cw - displayW) / 2, y: y + (rh - displayH) / 2, width: displayW, height: displayH}
          : fit({ x: cellX, y, width: cw, height: rh }, crop.width, crop.height);
        objects.push({ kind: 'image', ...rect, png, alt: [field.group, field.sample, field.field, titles[col]].join(' / ') });
        const bar = sharedBar ?? figureScaleBar(crop.width, mpp);
        if (!bar) return;
        const w = pxPerUm ? bar.lengthUm * pxPerUm : rect.width * bar.widthFraction;
        const inset = Math.min(9, rect.width * 0.03, rect.height * 0.05);
        const barHeight = Math.min(3, rect.height * 0.04);
        const x = rect.x + rect.width - inset - w, by = rect.y + rect.height - inset - barHeight;
        const scaleSize = Math.min(14, rect.height * 0.16, rect.width * 0.13);
        const labelWidth = Math.min(rect.width - inset, Math.max(w, scaleSize * 6));
        const lx = Math.max(rect.x, Math.min(x + (w - labelWidth) / 2, rect.x + rect.width - labelWidth));
        objects.push({ kind: 'bar', x, y: by, width: w, height: barHeight });
        objects.push({ kind: 'text', text: bar.lengthUm + ' µm', x: lx, y: by - scaleSize * 1.7,
          width: labelWidth, height: scaleSize * 1.5, size: scaleSize, color: 'FFFFFF', centered: true, bold: true });
      });
    });
    if (chart) {
      const rect = fit({ x: right + 19, y: top, width: chartWidth, height: Math.min(rowBlock, chunk.length * rh + (chunk.length - 1) * gap) }, chart.width, chart.height);
      objects.push({ kind: 'image', ...rect, png: chart.png, alt: chart.label });
      notes.push(chart.label);
    }
    pages.push({ width: figurePageSize.width, height: pageHeight, objects, notes: notes.join('\n') });
  }
  return pages;
}

function xml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function figureDisplayFont(item: TextObject) {
  const units = [...item.text].reduce((sum, ch) => sum + (ch.codePointAt(0)! > 255 ? 1.06 : /[MW@%]/.test(ch) ? 0.95 : 0.59), 0);
  return Math.min(item.size, item.width / Math.max(1, units));
}

export function ifFigureSvg(page: FigurePage): string {
  const elements = page.objects.map(item => {
    if (item.kind === 'image') return '<image x="' + item.x + '" y="' + item.y + '" width="' + item.width + '" height="' + item.height + '" href="' + xml(item.png) + '"><title>' + xml(item.alt) + '</title></image>';
    if (item.kind === 'bar') return '<rect x="' + item.x + '" y="' + item.y + '" width="' + item.width + '" height="' + item.height + '" fill="white"/>';
    const fontSize = figureDisplayFont(item);
    const x = item.centered ? item.x + item.width / 2 : item.x;
    const y = item.y + item.height / 2 + fontSize * 0.34;
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + (item.centered ? 'middle' : 'start') + '" font-family="Arial,sans-serif" font-weight="' + (item.bold ? 'bold' : 'normal') + '" font-size="' + fontSize + '" fill="#' + (item.color ?? '17212B') + '">' + xml(item.text) + '</text>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + page.width + '" height="' + page.height + '" viewBox="0 0 ' + page.width + ' ' + page.height + '"><rect width="100%" height="100%" fill="white"/>' + elements.join('') + '</svg>';
}

export async function ifFigurePptx(pages: FigurePage[]): Promise<Blob> {
  if (!pages.length) throw new Error('请选择视野 / Select fields');
  const { default: PptxGenJS } = await import('pptxgenjs');
  const deck = new PptxGenJS();
  deck.defineLayout({ name: 'IF', width: pages[0].width / 96, height: pages[0].height / 96 });
  deck.layout = 'IF';
  deck.author = 'WispLab';
  deck.title = 'IF';
  for (const page of pages) {
    const slide = deck.addSlide();
    for (const item of page.objects) {
      const rect = { x: item.x / 96, y: item.y / 96, w: item.width / 96, h: item.height / 96 };
      if (item.kind === 'image') slide.addImage({ ...rect, data: item.png, altText: item.alt });
      else if (item.kind === 'bar') slide.addShape(deck.ShapeType.rect, { ...rect, line: { transparency: 100 }, fill: { color: 'FFFFFF' } });
      else slide.addText(item.text, { ...rect, color: item.color ?? '17212B', bold: item.bold, fontFace: 'Arial',
        fontSize: figureDisplayFont(item) * 0.75, align: item.centered ? 'center' : 'left',
        valign: 'middle', margin: 0, breakLine: false, wrap: false });
    }
    slide.addNotes(page.notes);
  }
  return await deck.write({ outputType: 'blob', compression: true }) as Blob;
}
