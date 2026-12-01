import { useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { downloadBlob, svgToPngBlob } from '../core/export.ts';
import {
  calibratedCrop, defaultFigureSelection, defaultIfFigureSettings, fullField, ifFigurePptx, ifFigureSvg, layoutIfFigure, renderIfFigurePixels,
} from '../core/if-figure.ts';
import type { FigurePage, FigureRect, IfFigureChart, IfFigureField, IfFigureSettings, IfFigureView } from '../core/if-figure.ts';
import './IfFigurePanel.css';

interface Props {
  fields: IfFigureField[];
  lang: 'en' | 'zh';
  statisticsImage?: IfFigureChart;
  settings?: IfFigureSettings;
  onSettingsChange?: (settings: IfFigureSettings) => void;
}

function pngFor(field: IfFigureField, view: IfFigureView, crop: FigureRect, white: number, maxSide?: number): string {
  const raster = renderIfFigurePixels(field, view, crop, white, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = raster.width;
  canvas.height = raster.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法生成预览 / Canvas unavailable');
  const pixels = ctx.createImageData(raster.width, raster.height);
  pixels.data.set(raster.rgba);
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}

function sourcePoint(event: PointerEvent<SVGSVGElement>, rect: FigureRect) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.round(Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * rect.width),
    y: Math.round(Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) * rect.height),
  };
}

function CropEditor({ field, lang, crop, change, centerAt }: {
  field: IfFigureField; lang: Props['lang']; crop: FigureRect; change: (value: FigureRect) => void; centerAt?: (value: {x:number; y:number}) => void;
}) {
  const zh = lang === 'zh';
  const extent = fullField(field);
  const anchor = useRef<{x: number; y: number} | null>(null);
  const [drag, setDrag] = useState<FigureRect | null>(null);
  const source = useMemo(() => pngFor(field, 'source', fullField(field), 1, 640), [field]);
  const selected = drag ?? crop;
  function getRect(event: PointerEvent<SVGSVGElement>) {
    const from = anchor.current;
    if (!from) return null;
    const to = sourcePoint(event, extent);
    return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
  }
  return <div className="if-fig-editor">
    <p>{centerAt ? (zh ? '点击原图设置物理裁剪中心。' : 'Click the source to position the physical window.') : zh ? '在完整目标源图上拖动选择裁剪范围，所有配对通道使用同一选区。' : 'Drag on the full target source image to crop all paired channels together.'}</p>
    <svg role="img" aria-label={zh ? '源图与裁剪选区' : 'Source image and crop'} viewBox={'0 0 ' + extent.width + ' ' + extent.height}
      style={{aspectRatio: extent.width + ' / ' + extent.height}} preserveAspectRatio="none"
      onPointerDown={event => { if (event.button !== 0) return; if (centerAt) {centerAt(sourcePoint(event, extent)); return;} anchor.current = sourcePoint(event, extent); event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (anchor.current) setDrag(getRect(event)); }}
      onPointerCancel={() => { anchor.current = null; setDrag(null); }}
      onPointerUp={event => { const result = getRect(event); if (result && result.width && result.height) change(result); anchor.current = null; setDrag(null); }}>
      <image href={source} width={extent.width} height={extent.height} />
      <rect {...selected} fill="transparent" stroke="white" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      <rect {...selected} fill="transparent" stroke="#157a78" strokeWidth="1" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
    </svg>
    <div className="if-fig-editor-foot">
      <span>ROI ({selected.x}, {selected.y}) · {selected.width} × {selected.height} px</span>
      <button type="button" onClick={() => centerAt ? centerAt({x: extent.width/2, y: extent.height/2}) : change(extent)}>{centerAt ? (zh ? '居中' : 'Center window') : zh ? '使用全视野' : 'Use full field'}</button>
    </div>
    <p>{field.mpp ? (zh ? '原图校准 ' : 'Source calibration ') + field.mpp + ' µm/px' : (zh ? '可在视野设置填写已知的 µm/px，为该视野添加标尺。' : 'Enter the verified µm/px in the field settings to add its scale bar.')}</p>
  </div>;
}

type Rendered = {
  key: string; pages: FigurePage[]; chart?: IfFigureChart;
  images: { target: IfFigureField['target']['image']; nuclei?: IfFigureField['target']['image'] }[];
};

export function IfFigurePanel({ fields, lang, statisticsImage, settings, onSettingsChange }: Props) {
  const zh = lang === 'zh';
  const [local, setLocal] = useState<IfFigureSettings>(defaultIfFigureSettings);
  const currentSettings = settings ?? local;
  const { selection, crops, white, withChart } = currentSettings;
  function update(patch: Partial<IfFigureSettings>) {
    const next = { ...currentSettings, ...patch };
    if (settings === undefined) setLocal(next);
    onSettingsChange?.(next);
  }
  const [editor, setEditor] = useState<string | null>(null);
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const defaults = new Set(defaultFigureSelection(fields));
  const isSelected = (field: IfFigureField) => Object.hasOwn(selection, field.id) ? selection[field.id] : defaults.has(field.id);
  const freeCrop = (field: IfFigureField) => Object.hasOwn(crops, field.id) ? crops[field.id] : fullField(field);
  const selected = fields.filter(isSelected);
  const physical = currentSettings.physicalCrop;
  const allCalibrated = selected.length > 0 && selected.every(field => field.mpp && Number.isFinite(field.mpp) && field.mpp > 0);
  const physicalSize = physical ? {widthUm: Number(physical.widthUm), heightUm: Number(physical.heightUm)} : undefined;
  const cropsForDisplay = new Map<string, FigureRect>();
  let physicalError = '';
  for (const field of selected) {
    const free = freeCrop(field);
    try {
      cropsForDisplay.set(field.id, physical && physicalSize
        ? calibratedCrop(field, physicalSize.widthUm, physicalSize.heightUm, physical.centers?.[field.id] ?? {x: free.x + free.width/2, y: free.y + free.height/2})
        : free);
    } catch (e) { physicalError = field.field + ' · ' + (e instanceof Error ? e.message : String(e)); break; }
  }
  const chart = withChart ? statisticsImage : undefined;
  const key = JSON.stringify([lang, white, withChart, physicalSize, physicalError, selected.map(field => [
    field.id, field.group, field.sample, field.well, field.field, field.target.channel, field.nuclei?.channel,
    field.target.source, field.nuclei?.source, cropsForDisplay.get(field.id), field.mpp,
  ])]);
  const active = rendered?.key === key && rendered.chart?.png === chart?.png && rendered.chart?.label === chart?.label &&
    rendered.images.every((img, i) => img.target === selected[i].target.image && img.nuclei === selected[i].nuclei?.image) ? rendered : null;
  const pages = active?.pages;
  const current = pages?.[page];
  const svg = useMemo(() => current ? ifFigureSvg(current) : '', [current]);
  const chosen = fields.find(field => field.id === editor);

  async function run(work: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }
  function prepare() {
    return run(async () => {
      const fraction = Number(white) / 100;
      if (!(fraction > 0 && fraction <= 1)) throw new Error(zh ? '显示上限须大于 0 且不超过 100%。' : 'The display white point must be above 0 and at most 100%.');
      const rows = [];
      for (const field of selected) {
        // Yield between rows so high-resolution fields do not block painting continuously.
        await new Promise<void>(resolve => window.setTimeout(resolve, 0));
        const mpp = field.mpp;
        if (mpp !== undefined && (!Number.isFinite(mpp) || mpp <= 0)) throw new Error(zh ? '校准须为正数，未知时留空。' : 'Enter a positive calibration or leave it blank.');
        const crop = cropsForDisplay.get(field.id);
        if (!crop || physicalError) throw Error(physicalError);
        const images = { target: pngFor(field, 'target', crop, fraction), ...(field.nuclei ? {
          nuclei: pngFor(field, 'nuclei', crop, fraction), merge: pngFor(field, 'merge', crop, fraction),
        } : {}) };
        rows.push({ field, mpp, crop, images });
      }
      setRendered({ key, pages: layoutIfFigure(rows, lang, fraction, chart, physicalSize), chart,
        images: selected.map(field => ({ target: field.target.image, nuclei: field.nuclei?.image })) });
      setPage(0);
    });
  }
  if (!fields.length) return null;
  return <section className="panel if-fig" aria-label={zh ? 'IF 代表图排版' : 'IF figure layout'}>
    <h3>{zh ? '代表图排版' : 'Representative figure'}</h3>
    <p className="panel-note">{zh ? '每组默认选最接近组内视野中位数的一张；无测量值时选该组第一张。可自行调整。' : 'The default field is nearest the within-group field median, or first in input order if no measurement is available. You can change the selection.'}</p>
    <div className="if-fig-fields">{fields.map(field => <div key={field.id}>
      <label><input type="checkbox" checked={isSelected(field)}
        onChange={event => update({ selection: { ...selection, [field.id]: event.target.checked } })} />
        <span>{[field.group, field.sample, field.well, field.field].filter(Boolean).join(' / ')}</span></label>
      <button type="button" aria-expanded={editor === field.id} onClick={() => setEditor(editor === field.id ? null : field.id)}>{zh ? '范围与标尺' : 'Crop & scale'}</button>
    </div>)}</div>
    {chosen && (!physical || cropsForDisplay.has(chosen.id)) && <CropEditor key={chosen.id} field={chosen} lang={lang} crop={cropsForDisplay.get(chosen.id) ?? freeCrop(chosen)}
      centerAt={physical ? (position => update({physicalCrop:{...physical, centers:{...physical.centers, [chosen.id]:position}}})) : undefined}
      change={crop => update({ crops: { ...crops, [chosen.id]: crop } })} />}
    <div className="if-fig-settings">
      <label><input type="checkbox" checked={!!physical} disabled={!physical && !allCalibrated} onChange={e => {
        if (!e.target.checked) {update({physicalCrop: undefined}); return;}
        const width = Math.min(...selected.map(field => freeCrop(field).width * field.mpp!));
        const height = Math.min(...selected.map(field => freeCrop(field).height * field.mpp!));
        update({physicalCrop: {widthUm: String(width), heightUm: String(height)}});
      }}/>{zh ? '跨视野统一物理倍率' : 'Match physical scale across fields'}</label>
      {!allCalibrated && <p className="panel-note">{zh ? '请为所有选中视野填写已核实的正方形像素标定（µm/px）。' : 'Enter verified square-pixel calibration (µm/px) for every selected field.'}</p>}
      {physical && <>
        <label>{zh ? '物理宽度（µm）' : 'Physical width (µm)'} <input type="number" min="0" step="any" value={physical.widthUm} onChange={e => update({physicalCrop:{...physical, widthUm:e.target.value}})}/></label>
        <label>{zh ? '物理高度（µm）' : 'Physical height (µm)'} <input type="number" min="0" step="any" value={physical.heightUm} onChange={e => update({physicalCrop:{...physical, heightUm:e.target.value}})}/></label>
        <p className="panel-note">{zh ? '原图裁剪四舍五入到最近像素，所有页面采用同一 µm 显示比例。可在“范围与标尺”里选中心。' : 'Crops round to whole source pixels. One display scale applies across pages. Position each window in Crop & scale.'}</p>
      </>}
      {physicalError && <p role="alert">{physicalError}</p>}
      <label>{zh ? '统一显示上限（满量程 %）' : 'Shared display white (% of full range)'} <input type="number" min="0.001" max="100" step="any"
        value={white} onChange={event => update({ white: event.target.value })} /></label>
      {statisticsImage && <label><input type="checkbox" checked={withChart} onChange={event => update({ withChart: event.target.checked })} /> {zh ? '并排显示样本统计图' : 'Include sample chart'}</label>}
    </div>
    <div className="if-fig-actions">
      <button type="button" disabled={busy || !selected.length || !!physicalError} onClick={() => void prepare()}>{zh ? '生成排版预览' : 'Prepare figure preview'}</button>
      <button type="button" disabled={busy || !pages} onClick={() => pages && void run(async () => downloadBlob(await ifFigurePptx(pages), 'IF-figure.pptx'))}>{zh ? '导出可编辑 PPTX' : 'Export editable PPTX'}</button>
      <button type="button" disabled={busy || !svg} onClick={() => void run(async () => downloadBlob(await svgToPngBlob(svg), 'IF-figure-' + (page + 1) + '.png'))}>{zh ? '导出本页 PNG' : 'Export page PNG'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">{zh ? '正在生成…' : 'Preparing…'}</p>}
    {current && pages && <>
      {pages.length > 1 && <nav className="if-fig-nav" aria-label={zh ? '预览页' : 'Preview pages'}>
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>{zh ? '上一页' : 'Previous'}</button>
        <span>{page + 1} / {pages.length}</span>
        <button type="button" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}>{zh ? '下一页' : 'Next'}</button>
      </nav>}
      <img className="if-fig-preview" alt={zh ? '导出排版预览' : 'Export layout preview'} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} />
    </>}
  </section>;
}

export default IfFigurePanel;
