import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { analyzeIfExperiment, type IfExperimentField } from './if-experiment.ts';
import { buildIfPrism, buildIfWorkbook } from './if-experiment-export.ts';
import { ifSampleChart } from './if-experiment-chart.ts';

const field = (id: string, group: string, sample: string, well: string, value: number | null): IfExperimentField => ({
  fieldId: id, group, sample, well, source: id + '.tif',
  values: { rawMean: value, rawIntegrated: value === null ? null : value * 64 },
  details: { bitDepth: 16, targetSha256: 'sha-' + id, backgroundRects: '[{"x":0,"y":1,"width":2,"height":1}]' },
});
const series = (group: string, values: number[]) => values.map((x, i) => field(group+i, group, group+i, 'A1', x));
const fields = [...series('Control', [-2, 1, 4]), ...series('Treatment', [3, 5, 8, 9]), ...series('Third', [0, 2, 2])];

describe('IF experimental hierarchy', () => {
  it('weights technical wells equally despite unequal field counts and compares independent samples only', () => {
    const report = analyzeIfExperiment([
      field('01','C','s1','a',0), field('02','C','s1','a',2), field('03','C','s1','b',9),
      field('04','C','s2','a',1), field('05','T','s3','a',8), field('06','T','s4','a',12),
    ], 'rawMean', true);
    expect(report.wells[0].value).toBe(1);
    expect(report.samples[0]).toMatchObject({ value: 5, fieldCount: 3, wells: ['a','b'] });
    expect(report.groups.map((g) => g.n)).toEqual([2,2]);
    expect(report.comparisons[0]).toMatchObject({ groupA: 'C', groupB: 'T', difference: -7, adjustedP: null });
    expect(report.diagnostics).toEqual([]);
  });
  it('checks Welch and all-pairs Holm against R t.test and p.adjust', () => {
    const { comparisons } = analyzeIfExperiment(fields, 'rawMean', true);
    const raw = [0.07341996774804181, 0.87061879544416765, 0.03004548756761222];
    const adjusted = [0.14683993549608362, 0.87061879544416765, 0.09013646270283668];
    expect(comparisons.length).toBe(3);
    comparisons.forEach((row, i) => {
      expect(row.p).toBeCloseTo(raw[i], 12);
      expect(row.adjustedP).toBeCloseTo(adjusted[i], 12);
    });
  });
  it('retains zero, negative and missing distinctly without dropping a missing field during pooling', () => {
    const input = [field('0','C','001','1',0),field('1','C','001','1',null), field('2','C','002','2',-4),field('3','C','003','3',0)];
    const r = analyzeIfExperiment(input,'rawMean',true);
    expect(r.wells.map((w) => w.value)).toEqual([null,-4,0]);
    expect(r.samples.map((s) => s.value)).toEqual([null,-4,0]);
    expect(r.groups[0].n).toBe(2);
    expect(r.diagnostics).toContainEqual({ code: 'missingValue', ids: ['1'] });
    expect(r.comparisons).toEqual([]);
  });
  it('blocks duplicate fields, duplicate source files, blank metadata, unknown independence, shared samples and insufficient groups', () => {
    const fieldsWithDuplicates = [...fields, { ...fields[0], fieldId: 'alias' }, { ...fields[1], source: ' ' }];
    const r = analyzeIfExperiment(fieldsWithDuplicates, 'rawMean', true);
    expect(r.comparisons).toEqual([]);
    expect(r.samples.slice(0,2).map((s) => s.value)).toEqual([null,null]);
    expect(r.diagnostics.map((d) => d.code)).toEqual(expect.arrayContaining(['duplicateField','duplicateSource','missingIdentity']));
    expect(analyzeIfExperiment(fields,'rawMean').comparisons).toEqual([]);
    const paired = fields.map((f,i) => i === 3 ? { ...f, sample: fields[0].sample } : f);
    expect(analyzeIfExperiment(paired,'rawMean',true).diagnostics.map((d) => d.code)).toContain('sharedSample');
    const insufficient = analyzeIfExperiment([...fields, ...series('N1',[0])], 'rawMean',true);
    expect(insufficient.comparisons).toEqual([]);
    expect(insufficient.diagnostics).toContainEqual({ code: 'fewSamples', ids: ['N1'] });
  });
  it('does not pool incomparable source depths or invent p-values for degenerate pairwise comparisons', () => {
    const mixed = fields.map((f,i) => i === 0 ? { ...f, details: { bitDepth: 8 } } : f);
    const incompatible = analyzeIfExperiment(mixed,'rawMean',true);
    expect(incompatible.samples.every((s) => s.value === null)).toBe(true);
    expect(incompatible.comparisons).toEqual([]);
    const zero = analyzeIfExperiment([...series('A',[3,3]),...series('B',[2,2]),...series('C',[3,7])],'rawMean',true);
    expect(zero.comparisons[0]).toMatchObject({ difference: 1, t: null, p: null, adjustedP: null });
    expect(zero.diagnostics).toContainEqual({ code: 'zeroVariance', ids: ['A','B'] });
    expect(zero.comparisons[2].adjustedP).toBeGreaterThanOrEqual(zero.comparisons[2].p!);
  });
  it('exports and reopens a numeric, traceable workbook with uneven groups, numeric-looking IDs, safe text labels and diagnostic blanks', () => {
    const input = [
      field('001','=A','01','w1',0),field('002','=A','02','w2',4.5),
      field('003','乙','03','w1',-3),
    ];
    const r = analyzeIfExperiment(input,'rawMean', true);
    const wb = XLSX.read(XLSX.write(buildIfWorkbook(r,'en'),{ bookType: 'xlsx', type: 'buffer' }),{ type: 'buffer' });
    expect(wb.SheetNames).toEqual(['Fields','Wells','Samples','Groups','Comparisons','Prism matrix','Analysis status','Methods']);
    expect(wb.Sheets.Fields.A2).toMatchObject({ t: 's', v: '001' });
    expect(wb.Sheets.Fields.B2).toMatchObject({ t: 's', v: '=A' });
    expect(wb.Sheets.Fields.F2).toMatchObject({ t: 'n', v: 0 });
    expect(wb.Sheets.Fields.G2).toBeUndefined();
    const matrix = wb.Sheets['Prism matrix'];
    expect(matrix.B3).toBeUndefined();
    expect([matrix.A2.v, matrix.A3.v, matrix.B2.v]).toEqual([0,4.5,-3]);
    expect(wb.Sheets['Analysis status'].A2.v).toMatch(/fewer than two/);
    expect(buildIfWorkbook(r,'zh').SheetNames).toContain('视野');
  });
  it('exports a native Prism Column table with distinct sample rows and screened measurements', () => {
    const fields = [
      field('a','C & T','001','W1',0), field('b','C & T','002','W1',0.000001234567890123456),
      field('c','Other','样本<3>','W1',-3.75), field('d','Other','004','W1',null),
    ];
    const xml = buildIfPrism(analyzeIfExperiment(fields, 'rawMean'), 'en');
    expect(xml).toContain('TableType="OneWay"');
    expect(xml).toContain('<d>001</d><d>002</d><d>样本&lt;3&gt;</d><d>004</d>');
    expect(xml).toContain('<Title>C &amp; T</Title><Subcolumn><d>0</d><d>0.000001234567890123456</d><d/><d/>');
    expect(xml).toContain('<Title>Other</Title><Subcolumn><d/><d/><d>-3.75</d><d/>');
    expect(xml).not.toContain('<Script');
  });
  it('renders sample means including negative values, quotes user group names, and omits incomplete metrics', () => {
    const input = [field('1','A & B','<1>','a',-4),field('2','A & B','<2>','a',6)];
    const chart = ifSampleChart(analyzeIfExperiment(input,'rawMean'), 'en')!;
    expect(chart.svg).toContain('A &amp; B');
    expect(chart.svg).toContain('&lt;1&gt;');
    expect(chart.svg.match(/<circle /g)).toHaveLength(2);
    expect(ifSampleChart(analyzeIfExperiment(input,'perNucleus'),'zh')).toBeNull();
  });
});
