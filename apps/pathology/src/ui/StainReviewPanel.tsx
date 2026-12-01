import { useEffect, useMemo, useRef, useState } from 'react';
import { clipRect, nuclearIntensityGrade } from '../core/analysis/metrics';
import { downloadBlob, downloadText } from '../core/export';
import type { AnalysisResult, LoadedImage, Roi, StainProfile } from '../core/types';
import type { Language } from '../i18n';

interface Props {
  pixels: ImageData;
  image: LoadedImage;
  rois: Roi[];
  profile: StainProfile;
  result: AnalysisResult;
  language: Language;
}

const gradeColors = ['#0071aa', '#e8c547', '#ee8135', '#ab2449'];

export default function StainReviewPanel({ pixels, image, rois, profile, result, language }: Props) {
  const [opened, setOpened] = useState(false);
  const [regionId, setRegionId] = useState('');
  const [layer, setLayer] = useState<'area' | 'grades'>('area');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderError, setRenderError] = useState(false);
  const tr = (zh: string, en: string) => language === 'zh' ? zh : en;
  const isIhc = profile.id === 'h_dab';
  const selected = rois.find(r => r.id === regionId);
  const region = useMemo(() => clipRect(selected ?? { x: 0, y: 0, w: pixels.width, h: pixels.height }, pixels.width, pixels.height), [selected, pixels]);
  const metrics = selected ? result.perRoi.find(row => row.roiId === selected.id) : result.overall;
  const regionName = selected?.name ?? tr('整图', 'Whole image');
  const channel = isIhc ? 'DAB' : profile.id === 'masson' ? tr('苯胺蓝', 'Aniline blue') : tr('伊红', 'Eosin');
  const review = result.stainReview;
  const showGrades = layer === 'grades' && isIhc;
  const nuclei = useMemo(() => !opened || !review ? [] : review.nuclei.filter(n =>
    n.cx >= region.x && n.cy >= region.y && n.cx < region.x + region.w && n.cy < region.y + region.h),
    [opened, review, region]);
  const grades = useMemo(() => {
    const counts = [0, 0, 0, 0];
    for (const n of nuclei) counts[nuclearIntensityGrade(n.meanOd, result.thresholdUsed)]++;
    return counts;
  }, [nuclei, result.thresholdUsed]);
  const labels = [
    tr('原图（工作分辨率）', 'Original (working resolution)'),
    tr('苏木精', 'Hematoxylin'),
    tr(channel + '（已扣背景）', channel + ' (background corrected)'),
    showGrades ? tr('核中心与强度等级', 'Nuclear centroids and intensity grades') : tr('阳性面积掩膜', 'Positive area overlay'),
  ];
  const legend = showGrades ? grades.map((count, grade) => (grade ? grade + '+' : '0') + ' = ' + count).join('     ') :
    tr('紫色像素为阳性', 'Purple pixels are positive');
  const footer = tr('整图阈值', 'Global threshold') + ' ' + result.thresholdUsed + ' OD  ·  ' +
    tr('背景', 'Background') + ' ' + result.backgroundLevel + ' OD  ·  ' +
    tr('阳性面积', 'Positive area') + ' ' + ((metrics?.positiveFraction ?? 0) * 100).toFixed(2) + '%';
  const [sourceLabel, hLabel, signalLabel, classLabel] = labels;

  useEffect(() => {
    if (!opened || !review || !canvasRef.current || !result.overlay) return;
    const canvas = canvasRef.current;
    // Display a bounded preview. Classification and exports of numeric values use the full working ROI.
    const scale = Math.min(650 / region.w, 480 / region.h);
    const w = Math.max(1, Math.round(region.w * scale)), h = Math.max(1, Math.round(region.h * scale));
    const col = 680, row = h + 52;
    canvas.width = 2 * col;
    canvas.height = 2 * row + 136;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setRenderError(true); return; }
    setRenderError(false);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#172933'; ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(image.name, 18, 29, canvas.width - 36);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText(regionName + '  ·  x=' + region.x + ', y=' + region.y + '  ·  ' + region.w + ' × ' + region.h + ' px', 18, 55, canvas.width - 36);
    const mask = result.overlay.data;
    for (const [index, label] of [sourceLabel, hLabel, signalLabel, classLabel].entries()) {
      const x0 = (index % 2) * col + Math.floor((col - w) / 2);
      const y0 = 98 + Math.floor(index / 2) * row;
      ctx.fillStyle = '#172933'; ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillText(label, (index % 2) * col + 18, y0 - 10);
      const frame = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const sy = region.y + Math.min(region.h - 1, Math.floor((y + 0.5) * region.h / h));
        for (let x = 0; x < w; x++) {
          const p = sy * pixels.width + region.x + Math.min(region.w - 1, Math.floor((x + 0.5) * region.w / w));
          const dest = (y * w + x) * 4, src = p * 4;
          const gray = index === 1 ? 255 - review.counterstain[p] : 255 - review.correctedSignal[p];
          const alpha = index === 3 && !showGrades ? mask[src + 3] / 255 : 0;
          for (let c = 0; c < 3; c++) {
            frame.data[dest + c] = index === 1 || index === 2 ? gray : pixels.data[src + c] * (1 - alpha) + mask[src + c] * alpha;
          }
          frame.data[dest + 3] = 255;
        }
      }
      ctx.putImageData(frame, x0, y0);
      if (index === 3 && showGrades) {
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
        for (const n of nuclei) {
          ctx.beginPath();
          ctx.arc(x0 + (n.cx - region.x + 0.5) * w / region.w, y0 + (n.cy - region.y + 0.5) * h / region.h, 3.4, 0, 2 * Math.PI);
          ctx.fillStyle = gradeColors[nuclearIntensityGrade(n.meanOd, result.thresholdUsed)]; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.75; ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.fillStyle = '#172933'; ctx.font = '16px Arial, sans-serif';
    ctx.fillText(footer, 18, canvas.height - 38);
    if (showGrades) {
      grades.forEach((n, i) => {
        ctx.fillStyle = gradeColors[i]; ctx.fillRect(18 + i * 150, canvas.height - 26, 13, 13);
        ctx.fillStyle = '#172933'; ctx.fillText((i ? i + '+' : '0') + ' = ' + n, 38 + i * 150, canvas.height - 14);
      });
    } else ctx.fillText(legend, 18, canvas.height - 14);
  }, [opened, review, result.overlay, pixels, region, image.name, regionName, showGrades, nuclei, grades,
    result.thresholdUsed, footer, legend, sourceLabel, hLabel, signalLabel, classLabel]);

  if (!review || !metrics) return null;
  const fileStem = image.name.replace(/\.[^.]+$/, '') + '-' + regionName.replace(/[\\/:*?"<>|]/g, '_');
  function saveNuclei() {
    const header = ['file', 'region', 'working_x', 'working_y', 'mean_background_corrected_od', 'global_threshold', 'grade', 'touches_image_border'];
    const lines = nuclei.map(n => [image.name, regionName, n.cx, n.cy, n.meanOd, result.thresholdUsed, nuclearIntensityGrade(n.meanOd, result.thresholdUsed), n.touchesBorder]);
    const csv = [header, ...lines].map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    downloadText('\ufeff' + csv, fileStem + '-nuclei.csv', 'text/csv;charset=utf-8');
  }
  return <details className="panel stain-review" onToggle={e => setOpened(e.currentTarget.open)}>
    <summary>{tr('染色通道与区域复核', 'Stain channels and region review')}</summary>
    {opened && <>
      <div className="field-row">
        <label>{tr('复核区域', 'Review region')} <select value={selected?.id ?? ''} onChange={e => setRegionId(e.target.value)}>
          <option value="">{tr('整图', 'Whole image')}</option>{rois.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select></label>
        {isIhc && <label>{tr('叠加内容', 'Overlay layer')} <select value={layer} onChange={e => setLayer(e.target.value as typeof layer)}>
          <option value="area">{tr('阳性面积', 'Positive area')}</option><option value="grades">{tr('核强度 0 / 1+ / 2+ / 3+', 'Nuclear grades 0 / 1+ / 2+ / 3+')}</option>
        </select></label>}
      </div>
      <canvas ref={canvasRef} style={{width:'100%', height:'auto'}} aria-label={tr('同一区域四联复核图', 'Four-panel review of the same region')}/>
      <p className="panel-note">{tr('两个分离通道统一显示为光密度越高、颜色越深。区域沿用整图阈值。', 'Darker grayscale indicates greater optical density in both stain channels. All regions use the whole-image threshold.')}</p>
      {isIhc && <p>{tr('核内平均 DAB 强度分级', 'Grades from mean nuclear DAB intensity')} · {grades.map((n,i) => (i ? i + '+' : '0') + ' = ' + n).join(' / ')} · H-score {metrics.hScore?.toFixed(1) ?? '—'}</p>}
      <button type="button" disabled={renderError} onClick={() => canvasRef.current?.toBlob(blob => {
        if (blob) downloadBlob(blob, fileStem + '-review.png'); else setRenderError(true);
      }, 'image/png')}>{tr('导出复核图 PNG', 'Export review PNG')}</button>
      {isIhc && <button type="button" onClick={saveNuclei}>{tr('导出逐核 CSV', 'Export nuclear measurements CSV')}</button>}
      {renderError && <p role="alert">{tr('复核图生成失败，请重新打开复核面板。', 'The review image could not be generated. Reopen this panel to retry.')}</p>}
    </>}
  </details>;
}
