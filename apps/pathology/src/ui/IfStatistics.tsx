import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { useLanguage } from '../i18n.ts';
import { ifDiagnosticText, ifText } from '../i18n/if-experiment.ts';
import { downloadBlob, downloadText, svgToPngBlob } from '../core/export.ts';
import { analyzeIfExperiment, ifMetrics, type IfExperimentField, type IfExperiment, type IfMetric, type IfStatsSettings } from '../core/if-experiment.ts';
import { buildIfPrism, buildIfWorkbook } from '../core/if-experiment-export.ts';
import { ifSampleChart } from '../core/if-experiment-chart.ts';
import { formatP } from '../core/stats.ts';

export interface IfChartImage { png: string; width: number; height: number; label: string }
interface IfStatisticsProps {
  fields: IfExperimentField[];
  settings?: IfStatsSettings;
  onSettingsChange?: (settings: IfStatsSettings) => void;
  onReportChange?: (report: IfExperiment | null) => void;
  onMetricChange?: (metric: IfMetric) => void;
  onChartChange?: (image: IfChartImage | undefined) => void;
}

export function IfStatistics({ fields, settings, onSettingsChange, onChartChange, onMetricChange, onReportChange }: IfStatisticsProps) {
  const lang = useLanguage();
  const t = (key: Parameters<typeof ifText>[0]) => ifText(key, lang);
  const [localSettings, setLocalSettings] = useState<IfStatsSettings>({ metric: 'rawMean', confirmedDesign: null });
  const activeSettings = settings ?? localSettings;
  const { metric, confirmedDesign } = activeSettings;
  function changeSettings(patch: Partial<IfStatsSettings>) {
    const next = { ...activeSettings, ...patch };
    if (!settings) setLocalSettings(next);
    onSettingsChange?.(next);
  }
  const [failedChart, setFailedChart] = useState<string>();
  const design = JSON.stringify(fields.map((f) => [f.group, f.sample, f.well, f.fieldId, f.source, f.details?.targetSha256]));
  const independent = confirmedDesign === design;
  const report = useMemo(() => analyzeIfExperiment(fields, metric, independent), [fields, metric, independent]);
  const chart = useMemo(() => ifSampleChart(report, lang), [report, lang]);
  const svg = chart?.svg;
  const width = chart?.width;
  const height = chart?.height;
  const label = chart?.label;
  const reportSink = useRef(onReportChange);
  const lastReportSignature = useRef<string | null>(null);
  useEffect(() => { reportSink.current = onReportChange; }, [onReportChange]);
  useEffect(() => {
    if (!reportSink.current) return;
    const signature = JSON.stringify([report.metric, report.independentSamples, report.fields]);
    if (lastReportSignature.current === signature) return;
    lastReportSignature.current = signature;
    reportSink.current(report);
  }, [report]);
  useEffect(() => () => {
    lastReportSignature.current = null;
    reportSink.current?.(null);
  }, []);
  const metricSink = useRef(onMetricChange);
  useEffect(() => { metricSink.current = onMetricChange; }, [onMetricChange]);
  useEffect(() => { metricSink.current?.(metric); }, [metric]);
  const chartSink = useRef(onChartChange);
  useEffect(() => { chartSink.current = onChartChange; }, [onChartChange]);
  useEffect(() => {
    let active = true;
    chartSink.current?.(undefined);
    if (svg && width && height && label && chartSink.current) {
      void svgToPngBlob(svg).then((blob) => {
        if (!active) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (active && typeof reader.result === 'string') chartSink.current?.({ png: reader.result, width: width * 2, height: height * 2, label });
        };
        reader.readAsDataURL(blob);
      }).catch(() => { if (active) chartSink.current?.(undefined); });
    }
    return () => { active = false; };
  }, [svg, width, height, label]);
  const diagnostics = new Map<string, Set<string>>();
  for (const d of report.diagnostics) {
    const message = ifDiagnosticText(d, lang);
    if (!diagnostics.has(message)) diagnostics.set(message, new Set());
    for (const id of d.ids) diagnostics.get(message)!.add(id);
  }
  const number = (v: number | null) => v === null ? '—' : Number(v.toPrecision(5)).toString();
  return <section className="panel" aria-label={t('statistics')}>
    <h3>{t('statistics')}</h3>
    <label className="field-row">{t('metric')}
      <select value={metric} onChange={(e) => changeSettings({ metric: e.target.value as IfMetric })}>
        {ifMetrics.map((key) => <option key={key} value={key}>{t(key)}</option>)}
      </select>
    </label>
    <label><input type="checkbox" checked={independent} onChange={(e) => changeSettings({ confirmedDesign: e.target.checked ? design : null })}/> {t('confirm')}</label>
    <p className="panel-note">{t('unit')}</p>
    {report.groups.length > 0 && <div style={{ overflowX: 'auto' }}>
      <table className="result-table"><thead><tr>{(['group', 'count', 'mean', 'deviation'] as const).map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{report.groups.map((g) => <tr key={g.group}><td>{g.group}</td><td>{g.n}</td><td>{number(g.mean)}</td><td>{number(g.sd)}</td></tr>)}</tbody>
      </table>
    </div>}
    {chart && <>
      <img style={{ maxWidth: '100%', height: 'auto' }} alt={t('chart')} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(chart.svg)}`}/>
      <div className="export-buttons">
        <button onClick={() => downloadText(chart.svg, `IF-${metric}-samples.svg`, 'image/svg+xml;charset=utf-8')}>{t('chartSvg')}</button>
        <button onClick={async () => {
          setFailedChart(undefined);
          try { downloadBlob(await svgToPngBlob(chart.svg), `IF-${metric}-samples.png`); }
          catch { setFailedChart(chart.svg); }
        }}>{t('chartPng')}</button>
      </div>
      {failedChart === chart.svg && <p role="alert">{t('chartPngError')}</p>}
    </>}
    {report.comparisons.length > 0 && <div style={{ overflowX: 'auto' }}>
      <table className="result-table"><thead><tr><th>{t('groupA')}</th><th>{t('groupB')}</th><th>{t('difference')}</th><th>p</th>{report.groups.length > 2 && <th>{t('adjustedP')}</th>}</tr></thead>
        <tbody>{report.comparisons.map((c) => <tr key={JSON.stringify([c.groupA, c.groupB])}><td>{c.groupA}</td><td>{c.groupB}</td><td>{number(c.difference)}</td><td>{formatP(c.p)}</td>{report.groups.length > 2 && <td>{formatP(c.adjustedP)}</td>}</tr>)}</tbody>
      </table>
    </div>}
    {!!fields.length && <p className="panel-note">{t('tests')}</p>}
    {!!fields.length && diagnostics.size > 0 && <ul className="panel-note">{Array.from(diagnostics, ([message, ids]) =>
      <li key={message}>{message} {Array.from(ids).join(', ')}</li>
    )}</ul>}
    <button disabled={!fields.length} onClick={() => {
      const bytes = XLSX.write(buildIfWorkbook(report, lang), { bookType: 'xlsx', type: 'array' });
      downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `IF-${metric}.xlsx`);
    }}>{t('workbook')}</button>
    {!!report.samples.length && <details>
      <summary>{t('otherFormats')}</summary>
      <button onClick={() => downloadText(buildIfPrism(report, lang), `IF-${metric}.pzfx`, 'application/xml;charset=utf-8')}>{t('prismFile')}</button>
    </details>}
  </section>;
}
