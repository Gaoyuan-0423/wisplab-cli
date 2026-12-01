import * as XLSX from 'xlsx';
import type { Language } from '../i18n.ts';
import { ifDetailHeader, ifDiagnosticText, ifText } from '../i18n/if-experiment.ts';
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
      ...detailKeys.map((key) => f.details?.[key] ?? null)]),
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
