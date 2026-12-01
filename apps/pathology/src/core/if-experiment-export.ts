import * as XLSX from 'xlsx';
import type { Language } from '../i18n.ts';
import { ifDetailHeader, ifDiagnosticText, ifFocusLabel, ifText } from '../i18n/if-experiment.ts';
import { ifMetrics, type IfExperiment } from './if-experiment.ts';

type Cell = string | number | boolean | null;

/** Keep original numeric precision and string identifiers, including leading zeros. */
export function buildIfWorkbook(report: IfExperiment, lang: Language): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  const t = (key: Parameters<typeof ifText>[0]) => ifText(key, lang);
  const append = (name: string, rows: Cell[][]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = (rows[0] ?? []).map((header) => ({ wch: Math.max(15, Math.min(55, String(header).length + 7)) }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  };
  const detailKeys = [...new Set(report.fields.flatMap((f) => Object.keys(f.details ?? {})))];
  append(t('fields'), [
    [t('fieldId'), t('group'), t('sample'), t('well'), t('source'), ...ifMetrics.map(t), ...detailKeys.map((key) => ifDetailHeader(key, lang))],
    ...report.fields.map((f) => [f.fieldId, f.group, f.sample, f.well, f.source,
      ...ifMetrics.map((metric) => Number.isFinite(f.values[metric]) ? f.values[metric]! : null),
      ...detailKeys.map((key) => (key === 'focusStatus' || key === 'focusReview') && f.details?.[key]
        ? ifFocusLabel(f.details[key], lang) : f.details?.[key] ?? null)]),
  ]);
  append(t('wells'), [
    [t('group'), t('sample'), t('well'), t('numberFields'), t('fields'), t(report.metric)],
    ...report.wells.map((w) => [w.group, w.sample, w.well, w.fields.length, JSON.stringify(w.fields), w.value]),
  ]);
  append(t('samples'), [
    [t('group'), t('sample'), t('numberWells'), t('numberFields'), t('wells'), t(report.metric)],
    ...report.samples.map((s) => [s.group, s.sample, s.wells.length, s.fieldCount, JSON.stringify(s.wells), s.value]),
  ]);
  append(t('groups'), [
    [t('group'), t('count'), t('mean'), t('deviation'), t('metric')],
    ...report.groups.map((g) => [g.group, g.n, g.mean, g.sd, t(report.metric)]),
  ]);
  append(t('comparisons'), [
    [t('groupA'), t('groupB'), t('difference'), 'Welch t', 'df', 'p', t('adjustedP'), t('metric')],
    ...report.comparisons.map((c) => [c.groupA, c.groupB, c.difference, c.t, c.df, c.p, c.adjustedP, t(report.metric)]),
  ]);
  const matrix: Cell[][] = [report.groups.map((g) => g.group)];
  const maxSamples = report.groups.reduce((n, g) => Math.max(n, g.samples.length), 0);
  for (let row = 0; row < maxSamples; row++) matrix.push(report.groups.map((g) => g.samples[row]?.value ?? null));
  append(t('matrix'), matrix);
  append(t('checks'), [
    [t('checks'), t('ids')],
    ...(report.diagnostics.length
      ? report.diagnostics.map((d) => [ifDiagnosticText(d, lang), JSON.stringify(d.ids)])
      : [[t('none'), null]]),
  ]);
  append(t('methods'), [
    [t('metric'), t(report.metric)],
    [t('independent'), t(report.independentSamples ? 'yes' : 'no')],
    ...(report.fields.some(f => Object.hasOwn(f.details ?? {}, 'focusStatus')) ? [[lang === 'en' ? 'Focus QC' : '清晰度复核', lang === 'en'
      ? 'Computed on native target pixels. Variance score = population variance / mean on the 0–1 native scale. Sharpness = mean squared 4-neighbour difference / variance. Dimensions below 8 px, mean ≤0.1% of full scale or SD below max(1 count, 0.1% of full scale) are unassessable. Flag below half the median of at least two other informative sources of the same declared acquisition series, channel, dimensions, bit depth and calibration. Flags do not exclude data.'
      : '使用目标通道原始像素。归一化方差为满量程映射到 0–1 后的总体方差 / 均值。清晰度为水平及垂直相邻像素差平方均值 / 方差。边长不足 8 px、均值不超过满量程 0.1% 或标准差低于 max(1 个灰阶, 满量程 0.1%) 时不可判。与同一指定批次、通道、尺寸、位深、标定的至少两个其他有效来源比较，低于其中位数的一半时提示复核。提示不排除数据。']] : []),
    [t('methods'), t('formulas')], [t('methods'), t('unit')], [t('comparisons'), t('tests')],
  ]);
  return book;
}

function prismLabel(text: string): string {
  return Array.from(text, (char) => {
    const code = char.codePointAt(0)!;
    if ((code < 32 && ![9, 10, 13].includes(code)) || (code >= 0xd800 && code <= 0xdfff) ||
        code === 0xfffe || code === 0xffff) return '\uFFFD';
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' } as Record<string, string>)[char] ?? char;
  }).join('');
}

/** A Prism Column table. Each row belongs to exactly one sample, avoiding implied pairing.
 * Preserve missing cells with <d/> and let Prism render the original double precision values.
 */
export function buildIfPrism(report: IfExperiment, lang: Language): string {
  const rows = report.groups.flatMap((group) => group.samples);
  const rowTitles = rows.map((s) => `<d>${prismLabel(s.sample)}</d>`).join('');
  const columns = report.groups.map((g) => {
    const data = rows.map((s) => s.group === g.group && s.value !== null ? `<d>${s.value}</d>` : '<d/>').join('');
    return `<YColumn Width="120" Decimals="8" Subcolumns="1"><Title>${prismLabel(g.group)}</Title><Subcolumn>${data}</Subcolumn></YColumn>`;
  }).join('\n');
  const title = 'IF · ' + ifText(report.metric, lang);
  return `<?xml version="1.0" encoding="UTF-8"?>
<GraphPadPrismFile PrismXMLVersion="5.00">
<Created><OriginalVersion CreatedByProgram="WispLab"/></Created>
<TableSequence Selected="1"><Ref ID="Table0" Selected="1"/></TableSequence>
<Table ID="Table0" XFormat="none" YFormat="replicates" Replicates="1" TableType="OneWay" EVFormat="AsteriskAfterNumber">
<Title>${prismLabel(title)}</Title>
<RowTitlesColumn Width="150"><Subcolumn>${rowTitles}</Subcolumn></RowTitlesColumn>
${columns}
</Table>
</GraphPadPrismFile>
`;
}
