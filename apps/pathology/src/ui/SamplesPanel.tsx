import { t, useLanguage } from '../i18n.ts';
import { useMemo, useState } from 'react';
import { compareSampleGroups, groupsFromSamples } from '../core/api.ts';
import { summarizeSpecimens } from '../core/specimen-summary.ts';
import { groupBarChartSvg } from '../core/chart.ts';
import {
  downloadBlob,
  downloadText,
  exportWorkbook,
  METRIC_LABELS,
  metricsCsv,
  svgToPngBlob,
} from '../core/export.ts';
import { generateMethodsEn, generateMethodsZh } from '../core/methods.ts';
import { formatP, significanceStars } from '../core/stats.ts';
import type { AnalysisResult, MetricKey, ProjectState, SampleRecord } from '../core/types.ts';

interface SamplesPanelProps {
  project: ProjectState;
  /** 与诊断面板共享的比较指标 */
  statsMetric: MetricKey;
  canAddSample: boolean;
  disabled: boolean;
  onSampleUnitMode: (mode: "image" | "specimen") => void;
  onAddSample: (group: string) => void;
  onUpdateSample: (id: string, patch: Partial<SampleRecord>) => void;
  onDeleteSample: (id: string) => void;
  onStatus: (message: string, kind: 'ok' | 'error') => void;
  analysisResult: AnalysisResult | null;
  onStatsMetricChange: (metric: MetricKey) => void;
}

const METRIC_OPTIONS: MetricKey[] = [
  'positiveFraction',
  'labelingIndex',
  'hScore',
  'integratedOpticalDensity',
  'meanOpticalDensity',
  'densityPerMm2',
];

export default function SamplesPanel({
  project,
  statsMetric: metric,
  canAddSample,
  disabled,
  onAddSample,
  onSampleUnitMode,
  onUpdateSample,
  onDeleteSample,
  onStatus,
  onStatsMetricChange,
  analysisResult,
}: SamplesPanelProps) {
  const language = useLanguage();
  const [groupValue, setGroup] = useState<string | null>(null);
  const group = groupValue ?? t('对照组');

  const mode = project.sampleUnitMode ?? 'image';
  const summary = useMemo(() => mode === 'specimen' ? summarizeSpecimens(project.samples, metric) : null, [mode, project.samples, metric]);
  const groups = useMemo(() => summary?.groups ?? groupsFromSamples({samples: project.samples, metric}), [summary, project.samples, metric]);

  const report = useMemo(
    () => compareSampleGroups(groups),
    [groups],
  );

  const chartSvg = useMemo(() => {
    if (!report) return null;
    try {
      return groupBarChartSvg(report, {
        yLabel: t(METRIC_LABELS[metric], language),
        title: t(`${t(METRIC_LABELS[metric], language)} 组间比较`, language),
      });
    } catch {
      return null;
    }
  }, [report, metric, language]);

  return (
    <section className="panel">
      <h3>{t("样本库与组间统计")}</h3>
      <div className="field-row">
        <input
          type="text"
          value={group}
          onChange={(event) => setGroup(event.target.value)}
          placeholder={t("分组名")}
          disabled={disabled}
        />
        <button
          type="button"
          disabled={!canAddSample || disabled || group.trim() === ''}
          onClick={() => onAddSample(group.trim())}
        >
          {t("加入样本")}</button>
      </div>
      <p className="panel-note">
        {t("每张图分析后可加入样本库，保存指标、原文件和分析设置；历史条目若缺原图会明确提示。比较处理组请分别加入并标注分组。")}</p>

      {project.samples.length > 0 && <label className="field-row">{t('统计单位')}
        <select value={mode} onChange={e => onSampleUnitMode(e.target.value as typeof mode)}>
          <option value="image">{t('每张图像（各图独立）')}</option><option value="specimen">{t('独立生物样本')}</option>
        </select></label>}
      {summary && <p className="panel-note">{t('请只合并相同染色指标和采集条件的视野。每组至少两个有值的独立样本才能比较。')}</p>}
      {summary && <p className="panel-note" role="status">{summary.issues.includes('incomplete') ? t('请给每个视野填写样本编号和分组。') :
        summary.issues.includes('mixed-stains') ? t('样本库包含不同染色预设，请分开比较。') :
        summary.issues.includes('cross-group') ? t('同一样本出现在不同组，不能按独立组比较。') :
        t('同一样本的有效视野先等权平均，每个样本贡献一个值。') + '  n = ' + summary.specimens.length}</p>}
      {project.samples.length > 0 && (
        <ul className="roi-list">
          {project.samples.map((sample) => (
            <li key={sample.id}>
              <input
                className="sample-name"
                value={sample.group}
                onChange={(event) => onUpdateSample(sample.id, { group: event.target.value })}
                aria-label={t("分组")}
              />
              {mode === 'specimen' && <input value={sample.specimenId ?? ''} placeholder={t('生物样本编号')}
                aria-label={t('生物样本编号') + ' · ' + sample.name} onChange={e => onUpdateSample(sample.id, { specimenId: e.target.value })} />}
              <span className="roi-size" title={sample.imageName}>{sample.name}</span>
              <button type="button" className="link-button" onClick={() => onDeleteSample(sample.id)}>
                {t("删除")}</button>
            </li>
          ))}
        </ul>
      )}

      {project.samples.length >= 2 && (
        <div className="field-row">
          <label>{t("比较指标")}</label>
          <select
            value={metric}
            onChange={event => onStatsMetricChange(event.target.value as MetricKey)}
          >
            {METRIC_OPTIONS.map((key) => (
              <option key={key} value={key}>{t(METRIC_LABELS[key])}</option>
            ))}
          </select>
        </div>
      )}

      {(report || analysisResult) && (
        <div className="stats-block">
          {report && (
            <>
          <table className="result-table">
            <thead>
              <tr>
                <th>{t("检验")}</th>
                <th>{t("统计量")}</th>
                <th>{t("p / 校正 p")}</th>
                <th>{t("显著性")}</th>
              </tr>
            </thead>
            <tbody>
              {report.omnibusParametric && (
                <tr>
                  <td>{t(report.omnibusParametric.label)}</td>
                  <td>{formatNumber(report.omnibusParametric.statistic)}</td>
                  <td>{formatP(report.omnibusParametric.p)}</td>
                  <td>{significanceStars(report.omnibusParametric.p)}</td>
                </tr>
              )}
              {report.omnibusNonParametric && (
                <tr>
                  <td>{t(report.omnibusNonParametric.label)}</td>
                  <td>{formatNumber(report.omnibusNonParametric.statistic)}</td>
                  <td>{formatP(report.omnibusNonParametric.p)}</td>
                  <td>{significanceStars(report.omnibusNonParametric.p)}</td>
                </tr>
              )}
              {report.pairwise.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>—</td>
                  <td>
                    {formatP(row.p)} → {formatP(row.adjustedP)}
                  </td>
                  <td>{significanceStars(row.adjustedP)}</td>
                </tr>
              ))}
            </tbody>
          </table>
              <p className="panel-note">{t(report.recommendation)}</p>
            </>
          )}
          {analysisResult && !report && (
            <p className="panel-note">
              {t("当前整图结果可导出（阈值 ")}{analysisResult.thresholdUsed} {t("· 核阈值 ")}{analysisResult.nuclearThresholdUsed}{t("）；加入 ≥2 组样本后可做组间统计。")}</p>
          )}
          {chartSvg && (
            <div
              className="chart-preview"
              // 图表为本地生成的静态 SVG
              dangerouslySetInnerHTML={{ __html: chartSvg }}
            />
          )}
          <div className="export-buttons">
            <button
              type="button"
              onClick={() => {
                exportWorkbook(project.samples, report, project, analysisResult, metric);
                onStatus('已导出 Excel（指标/统计/Methods/项目信息）', 'ok');
              }}
            >
              {t("导出 Excel")}</button>
            <button
              type="button"
              onClick={() => {
                downloadText(metricsCsv(project.samples), `pathology-metrics-${dateStamp()}.csv`, 'text/csv;charset=utf-8');
                onStatus('已导出 CSV', 'ok');
              }}
            >
              {t("导出 CSV")}</button>
            {chartSvg && (
              <>
                <button
                  type="button"
                  onClick={() => downloadText(chartSvg, `pathology-chart-${dateStamp()}.svg`, 'image/svg+xml')}
                >
                  {t("图表 SVG")}</button>
                <button
                  type="button"
                  onClick={() => {
                    void svgToPngBlob(chartSvg).then((blob) => {
                      downloadBlob(blob, `pathology-chart-${dateStamp()}.png`);
                      onStatus('已导出图表 PNG', 'ok');
                    });
                  }}
                >
                  {t("图表 PNG")}</button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const text = `${generateMethodsZh(project, analysisResult)}\n\n${generateMethodsEn(project, analysisResult)}`;
                  try {
                    await navigator.clipboard.writeText(text);
                    onStatus('Methods 已复制到剪贴板', 'ok');
                  } catch {
                    downloadText(text, `pathology-methods-${dateStamp()}.txt`);
                    onStatus('剪贴板不可用，已下载 Methods 文本', 'ok');
                  }
                })();
              }}
            >
              {t("复制 Methods")}</button>
          </div>
        </div>
      )}
    </section>
  );
}

function formatNumber(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(1) : value.toFixed(3);
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
