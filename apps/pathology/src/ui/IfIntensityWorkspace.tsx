import { useEffect, useMemo, useRef, useState } from 'react';
import { decodeIntensityImage, assertMatchingIntensityFields, type IntensityRect } from '../core/if-intensity.ts';
import { measureIfField, newIfField, type IfChannel, type IfField, type IfSource } from '../core/if-workflow.ts';
import type { IfWorkspaceSettings } from '../project-io.ts';
import { useLanguage } from '../i18n.ts';
import { withIfFocusComparisons } from '../core/if-focus.ts';
import { ifFocusLabel } from '../i18n/if-experiment.ts';
import { IfFieldCanvas } from './IfFieldCanvas.tsx';
import { IfStatistics } from './IfStatistics.tsx';
import { IfFigurePanel } from './IfFigurePanel.tsx';
import type { IfExperiment, IfExperimentField, IfMetric } from '../core/if-experiment.ts';
import type { IfFigureField } from '../core/if-figure.ts';
import './if-intensity.css';

const decodedFiles = new WeakMap<File, Promise<IfSource>>();
function readSource(file: File) {
  if (file.size > 256 * 1024 * 1024) return Promise.reject(Error('原图超过 256 MiB / Source file exceeds 256 MiB'));
  let pending = decodedFiles.get(file);
  if (!pending) {
    pending = file.arrayBuffer().then(async bytes => ({
      name: file.name, image: decodeIntensityImage(bytes),
      sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join(''),
    }));
    decodedFiles.set(file, pending);
  }
  return pending;
}
type Field = IfField<File>;
type Calculated = ReturnType<typeof measureIfField>;
type Chart = { png: string; width: number; height: number; label: string };
const empty: Field[] = [];
const accepted = '.tif,.tiff,.png';
function channels(count: number) { return count === 1 ? ['Gray'] : ['R', 'G', 'B']; }
const formatValue = (value: number | null | undefined) => value == null ? '—' : Number(value.toPrecision(7)).toString();
type Props = IfWorkspaceSettings & { onSettings: (settings: IfWorkspaceSettings) => void; onReportChange: (report: IfExperiment | null) => void; fields?: Field[]; currentFile?: File | null; onChange: (change: (old: Field[]) => Field[]) => void };

export default function IfIntensityWorkspace({ fields = empty, currentFile, onChange, onReportChange, ifStatsSettings, ifFigureSettings, onSettings }: Props) {
  const lang = useLanguage();
  const say = (zh: string, en: string) => lang === 'en' ? en : zh;
  const [selected, select] = useState('');
  const [sourceMap, setSources] = useState(new Map<File, IfSource>());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [nuclearView, setNuclearView] = useState(false);
  const [figureMetric, setFigureMetric] = useState<IfMetric>('rawMean');
  const [chart, setChart] = useState<Chart>();
  const [rectText, setRectText] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [cache] = useState(() => new WeakMap<File, { parameters: string; nuclearFile: File | null; result: Calculated }>());
  useEffect(() => {
    let active = true;
    const files = new Set(fields.flatMap(f => f.nuclearFile ? [f.file, f.nuclearFile] : [f.file]));
    void Promise.all([...files].map(async file => {
      try { return [file, await readSource(file)] as const; }
      catch (e) { if (active) setError(file.name + ' · ' + String(e)); return null; }
    })).then(pairs => {
      if (active) setSources(previous => {
        const next = new Map(pairs.filter(p => p !== null));
        return next.size === previous.size && [...next.keys()].every(key => previous.has(key)) ? previous : next;
      });
    });
    return () => { active = false; };
  }, [fields]);

  const data = useMemo(() => fields.map(field => {
    const target = sourceMap.get(field.file);
    try {
      if (!target) return { field };
      const { file, nuclearFile, id: _id, fieldId, group, sample, well, mpp, focusBatch, focusReview, ...options } = field;
      const parameters = JSON.stringify(options);
      let previous = cache.get(file);
      if (!previous || previous.parameters !== parameters || previous.nuclearFile !== nuclearFile) {
        const result = measureIfField(field, target, nuclearFile ? sourceMap.get(nuclearFile) : undefined);
        previous = { parameters, nuclearFile, result };
        cache.set(file, previous);
      }
      const measurement = previous.result;
      const row = { ...measurement.row, fieldId, group, sample, well, details: { ...measurement.row.details, micronsPerPixel: mpp, focusBatch: focusBatch?.trim() ?? '', focusReview: focusReview ?? null } };
      return { field, target, calculated: { ...measurement, row } };
    } catch (e) { return { field, target, error: String(e) }; }
  }), [fields, sourceMap, cache]);
  const entry = data.find(d => d.field.id === selected) ?? data[0];
  const f = entry?.field;
  const result = entry?.calculated;
  const target = entry?.target;
  const rows = useMemo((): IfExperimentField[] => data.map(({ field, calculated, error }) => calculated?.row ?? ({
    fieldId: field.fieldId, group: field.group, sample: field.sample, well: field.well, source: field.file.name,
    values: {}, details: { measurementError: error ?? 'Loading source' },
  })), [data]);
  const focusRows = useMemo(() => withIfFocusComparisons(rows), [rows]);
  const focus = focusRows[data.findIndex(item => item === entry)]?.details;
  const figures = useMemo((): IfFigureField[] => data.flatMap(({ field, target, calculated }) => {
    if (!target || !calculated) return [];
    return [{ id: field.id, field: field.fieldId, group: field.group, sample: field.sample, well: field.well,
      value: calculated.row.values[figureMetric] ?? undefined,
      target: { image: target.image, channel: field.channel, source: target.name },
      nuclei: calculated.nuclear ? { image: calculated.nuclear.image, channel: field.nuclearChannel, source: calculated.nuclear.name } : undefined,
      mpp: field.mpp ?? undefined }];
  }), [data, figureMetric]);
  function patch(values: Partial<Field>) {
    if (f) onChange(all => all.map(old => old.id === f.id ? { ...old, ...values } : old));
  }
  async function add(files: File[]) {
    if (!files.length) return;
    setBusy(true); setError('');
    try {
      const candidates: Field[] = [];
      const seen = new Set((await Promise.all(fields.map(existing => readSource(existing.file)))).map(s => s.sha256));
      for (const file of files) {
        const source = await readSource(file);
        if (seen.has(source.sha256)) throw Error(say('已存在相同原图', 'Duplicate source image') + ' · ' + file.name);
        seen.add(source.sha256);
        candidates.push(newIfField(file, file.name.replace(/\.[^.]+$/, ''), source.image.channels === 1 ? 0 : 1, crypto.randomUUID()));
      }
      if (!mounted.current) return;
      onChange(all => [...all, ...candidates]); select(candidates[0].id); setNuclearView(false);
    } catch (e) { if (mounted.current) setError(String(e)); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function pair(file: File) {
    if (!f || !target) return;
    setError(''); setBusy(true);
    try {
      const other = await readSource(file);
      assertMatchingIntensityFields(target.image, other.image);
      if (mounted.current) patch({ nuclearFile: file, nuclearMode: 'file', nuclearChannel: other.image.channels === 1 ? 0 : 2, threshold: null, countReviewed: false });
    } catch (e) { if (mounted.current) setError(String(e)); }
    finally { if (mounted.current) setBusy(false); }
  }
  function addRect(rect: IntensityRect) {
    if (!f || !target) return;
    if (!Number.isInteger(rect.x) || !Number.isInteger(rect.y) || !Number.isInteger(rect.width) || !Number.isInteger(rect.height)
        || rect.x < 0 || rect.y < 0 || rect.width < 1 || rect.height < 1
        || rect.x + rect.width > target.image.width || rect.y + rect.height > target.image.height) {
      setError(say('选区须在原图内，并使用整数像素坐标。', 'Use integer pixel coordinates within the source image.')); return;
    }
    setError(''); setRectText(''); patch({ background: [...f.background, rect] });
  }
  const nuc = f?.nuclearMode === 'channel' ? target : f?.nuclearMode === 'file' && f.nuclearFile ? sourceMap.get(f.nuclearFile) : undefined;
  const viewNuc = nuclearView && !!nuc;
  const shown = viewNuc ? nuc : target;
  return <main className="if-workspace">
    <section className="panel if-import"><h2>{say('荧光强度定量','Fluorescence intensity')}</h2>
      <label>{say('导入目标原图，可多选','Import target images (multiple files)')} <input type="file" accept={accepted} multiple disabled={busy}
        onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void add(files); }}/></label>
      {currentFile && <button disabled={busy} onClick={() => void add([currentFile])}>{say('使用工作台当前原图','Use current workbench source')}</button>}
      <p className="panel-note">{say('输入二维 8/16 位 TIFF 或 PNG。每个文件对应一个视野，单独拍摄的核染图在对应视野内配对。','Use 2D 8/16-bit TIFF or PNG. Import one target file per field, then pair separately acquired nuclear images within the matching field.')}</p>
      {busy && <span role="status">{say('正在读取原图…','Reading source images…')}</span>}
      {error && <p role="alert">{error}</p>}
    </section>
    {f && <section className="panel if-editor">
      <div className="if-field-header"><label>{say('当前视野','Current field')} <select value={f.id} disabled={busy} onChange={e => { select(e.target.value); setNuclearView(false); setRectText(''); setError(''); }}>
        {fields.map((item,i) => <option key={item.id} value={item.id}>{i + 1}. {item.fieldId || item.file.name}</option>)}
      </select></label><button onClick={() => onChange(all => all.filter(item => item.id !== f.id))} disabled={busy}>{say('移除当前视野','Remove current field')}</button></div>
      {entry?.error && <p role="alert">{entry.error}</p>}
      <div className="if-editor-grid"><div>
        {target && <><div className="if-view-controls">
          <button aria-pressed={!viewNuc} onClick={() => setNuclearView(false)}>{say('目标与背景选区','Target and background')}</button>
          {nuc && <button aria-pressed={viewNuc} onClick={() => setNuclearView(true)}>{say('核染与计数掩膜','Nuclear image and mask')}</button>}
        </div>
        <IfFieldCanvas key={f.id + (viewNuc ? '-n' : '-t')} image={viewNuc ? nuc!.image : target.image}
          channel={viewNuc ? f.nuclearChannel : f.channel} rectangles={viewNuc ? [] : f.background}
          mask={viewNuc ? result?.segmentation?.mask : undefined} onAdd={viewNuc ? undefined : addRect}
          label={viewNuc ? say('核染掩膜','Nuclear mask') : say('目标原图背景选区','Source image with background regions')}/>
        <p className="panel-note">{shown?.name} · {shown?.image.width} × {shown?.image.height} px · {shown?.image.bitDepth}-bit<br/>
        {viewNuc ? say('绿色叠加为候选核。','Green overlay marks candidate nuclei.') : say('在图上拖动可添加矩形背景。预览自动拉伸，定量使用原始像素。','Drag to add background regions. Preview contrast is stretched. Measurements use source pixels.')}</p></>}
      </div><div className="if-field-settings">
        <div className="if-field-grid">{([['fieldId','视野编号','Field ID'],['group','分组','Group'],['sample','独立样本编号','Independent sample ID'],['well','孔编号','Well ID']] as const).map(([key,zh,en]) =>
          <label key={key}>{say(zh,en)}<input value={f[key]} onChange={e => patch({ [key]: e.target.value })}/></label>)}</div>
        {target && <label>{say('目标通道','Target channel')} <select value={f.channel} onChange={e => patch({ channel: Number(e.target.value) as IfChannel, countReviewed: false, focusReview: undefined })}>
          {channels(target.image.channels).map((c,i) => <option key={c} value={i}>{c}</option>)}</select></label>}
        <div><label>{say('背景选区（x, y, 宽, 高）','Background region (x, y, width, height)')}
          <input placeholder="0, 0, 10, 10" value={rectText} onChange={e => setRectText(e.target.value)}/></label>
          <button disabled={!rectText.trim()} onClick={() => {
            const parts = rectText.trim().split(/[ ,，]+/).map(Number);
            if (parts.length !== 4) { setError(say('请输入四个整数。','Enter four integers.')); return; }
            const [x,y,width,height] = parts; addRect({ x,y,width,height });
          }}>{say('添加选区','Add region')}</button>
          {f.background.map((r,i) => <button key={i} title={say('移除此选区','Remove region')} onClick={() => patch({ background: f.background.filter((_,index) => index !== i) })}>{r.x},{r.y} · {r.width}×{r.height} ×</button>)}
        </div>
        <label>{say('核数来源','Nuclear count source')} <select value={f.nuclearMode} onChange={e => {
          const mode = e.target.value as Field['nuclearMode'];
          const pairedChannels = f.nuclearFile ? sourceMap.get(f.nuclearFile)?.image.channels : undefined;
          const channel = mode === 'channel' ? (f.channel === 2 ? 1 : 2) : pairedChannels === 1 ? 0 : f.nuclearChannel;
          patch({ nuclearMode: mode, nuclearChannel: channel,
            countReviewed: false, threshold: null }); setNuclearView(mode === 'channel' || mode === 'file');
        }}><option value="none">{say('不按核数归一化','No nuclear normalization')}</option>
          <option value="manual">{say('已复核的人工计数','Reviewed manual count')}</option>
          {target?.image.channels === 3 && <option value="channel">{say('同一原图内的核染通道','Nuclear channel in this image')}</option>}
          <option value="file">{say('单独配对的核染原图','Separate matched nuclear image')}</option></select></label>
        {f.nuclearMode === 'manual' && <label>{say('人工核数','Manual nuclei count')} <input type="number" min="0" step="1" value={f.manualCount ?? ''} onChange={e => patch({ manualCount: Number.isSafeInteger(e.target.valueAsNumber) && e.target.valueAsNumber >= 0 ? e.target.valueAsNumber : null })}/></label>}
        {f.nuclearMode === 'file' && <label>{say('同视野核染文件','Matching nuclear file')} <input type="file" accept={accepted} disabled={busy} onChange={e => {
          const file = e.target.files?.[0]; e.target.value = ''; if (file) void pair(file);
        }}/>{f.nuclearFile?.name}</label>}
        {nuc && <><label>{say('核染通道','Nuclear channel')} <select value={f.nuclearChannel} onChange={e => patch({ nuclearChannel: Number(e.target.value) as IfChannel, countReviewed: false })}>
          {channels(nuc.image.channels).map((c,i) => <option key={c} value={i}>{c}</option>)}</select></label>
          <div className="if-field-grid"><label>{say('核阈值（空白用 Otsu）','Nuclear threshold (blank for Otsu)')}<input type="number" min="0" max={2 ** nuc.image.bitDepth - 1} value={f.threshold ?? ''} onChange={e => patch({ threshold: Number.isSafeInteger(e.target.valueAsNumber) && e.target.valueAsNumber >= 0 ? e.target.valueAsNumber : null, countReviewed: false })}/></label>
          <label>{say('最小核面积（像素）','Min. nuclear area (pixels)')}<input type="number" min="1" value={f.minArea} onChange={e => patch({ minArea: Math.max(1, Math.round(e.target.valueAsNumber || 1)), countReviewed: false })}/></label></div>
          {result?.segmentation && <label><input type="checkbox" checked={f.countReviewed} onChange={e => patch({ countReviewed: e.target.checked })}/> {say('已复核核染掩膜','Nuclear mask reviewed')} · {result.segmentation.count} {say('个候选核','candidate nuclei')}</label>}</>}
        <label>{say('已知像素校准（µm/px）','Verified calibration (µm/px)')} <input type="number" min="0" step="any" value={f.mpp ?? ''} onChange={e => patch({ mpp: e.target.valueAsNumber > 0 ? e.target.valueAsNumber : null })}/></label>
      </div></div>
      {focus && Object.hasOwn(focus, 'focusStatus') && <section aria-label={say('视野清晰度复核', 'Field focus review')}>
        <h3>{say('视野清晰度复核', 'Field focus review')}</h3>
        <div className="if-field-grid">
          <label>{say('可比成像批次','Comparable acquisition series')}<input value={f.focusBatch ?? ''} onChange={e => patch({ focusBatch: e.target.value })}/></label>
          <label>{say('清晰度人工判断','Manual focus assessment')}<select value={f.focusReview ?? ''} onChange={e => patch({ focusReview: e.target.value as Field['focusReview'] || undefined })}>
            <option value="">{say('待复核','Unreviewed')}</option>
            <option value="clear">{ifFocusLabel('clear', lang)}</option><option value="suspect">{ifFocusLabel('suspect', lang)}</option>
          </select></label>
        </div>
        <p className="panel-note">{say('同一批次编号表示同一标记、光学和采集设置。清晰度低于至少两个其他可比视野中位数的一半时提示复核，所有视野仍参与原有统计。','Use one series ID for the same marker, optics and acquisition settings. Sharpness below half the median of at least two other comparable fields prompts review. All fields retain their original statistical inclusion.')}</p>
        <p>{ifFocusLabel(focus.focusStatus,lang)} · {say('清晰度','Sharpness')} {formatValue(focus.focusSharpness as number | null)} · {say('其他视野','Other fields')} {String(focus.focusPeerCount)}</p>
        {focusRows.some(row => row.details?.focusStatus === 'low-relative-score') && <div>
          {say('批次中建议复核的视野','Fields flagged for review')} {focusRows.map((row,index) =>
            row.details?.focusStatus === 'low-relative-score' && <button key={data[index].field.id} onClick={() => { select(data[index].field.id); setNuclearView(false); setRectText(''); }}>{row.fieldId}</button>)}
        </div>}
      </section>}
      {result && <div className="if-measurements">{([
        [say('原始 MFI','Raw MFI'), result.row.values.rawMean],
        [say('背景均值','Background mean'), result.measurement.backgroundMean],
        [say('校正 MFI','Corrected MFI'), result.row.values.correctedMean],
        [say('原始积分强度','Raw integrated intensity'), result.row.values.rawIntegrated],
        [say('背景校正积分 / 核','Corrected intensity / nucleus'), result.row.values.perNucleus],
        [say('满量程像素','Full-scale pixels'), result.measurement.saturatedPixels],
      ] as const).map(([label,v]) => <div key={label}><span>{label}</span><strong>{formatValue(v)}</strong></div>)}</div>}
    </section>}
    {fields.length > 0 && <><IfStatistics settings={ifStatsSettings} onSettingsChange={ifStatsSettings => onSettings({ ifStatsSettings })} onReportChange={onReportChange} fields={rows} onMetricChange={setFigureMetric} onChartChange={setChart}/><IfFigurePanel settings={ifFigureSettings} onSettingsChange={ifFigureSettings => onSettings({ ifFigureSettings })} fields={figures} lang={lang} statisticsImage={chart}/></>}
  </main>;
}
