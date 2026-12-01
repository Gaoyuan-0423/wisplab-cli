import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { compareSampleGroups, groupsFromSamples, buildFullReport } from './api';
import { buildWorkbook } from './export';
import { summarizeSpecimens } from './specimen-summary';
import { createEmptyProject, type SampleRecord } from './types';

function field(specimenId: string, group: string, hScore: number | null): SampleRecord {
  return { id: group + specimenId, specimenId, group, name: specimenId, addedAt: 0, imageName: 'field.tif',
    metrics: { roiId: null, roiName: 'whole', pixelCount: 100, positiveFraction: 0, positiveNuclei: 0,
      totalNuclei: 0, labelingIndex: null, integratedOpticalDensity: 0, meanOpticalDensity: null,
      borderNuclei: 0, estimatedTotalCount: null, densityPerMm2: null, hScore } };
}

describe('biological specimen as the unit of comparison', () => {
  const samples = [field('A1', 'A', 10), field('A1', 'A', 30), field('A2','A',80), field('B1','B',30), field('B2','B',48)];
  it('assigns one equal-weight mean per specimen in the plot, report and workbook', () => {
    const project = {...createEmptyProject(), samples, sampleUnitMode: 'specimen' as const};
    const source = {samples, metric: 'hScore' as const, mode: 'specimen' as const};
    const groups = groupsFromSamples(source);
    expect(groups[0].values).toEqual([20,80]);
    const report = compareSampleGroups(groups);
    expect(report?.ns).toEqual([2,2]);
    expect(report?.means[0]).toBe(50);
    expect(buildFullReport(project, null, null, source).specimenSummary?.specimens).toHaveLength(4);
    const wb = buildWorkbook(samples, report, project, null, 'hScore');
    expect(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]], {header: 1})[1]).toEqual(['A1','A',2,20]);
  });
  it('keeps incomplete, mixed, cross-group and singleton comparisons out of every report', () => {
    expect(summarizeSpecimens([...samples, field('', 'A', 4)], 'hScore').issues).toContain('incomplete');
    expect(summarizeSpecimens([...samples, field('A2', 'B', 30)], 'hScore').issues).toContain('cross-group');
    expect(summarizeSpecimens([{...samples[0], profileId:'masson'}, {...samples[2], profileId:'h_dab'}], 'hScore').issues).toContain('mixed-stains');
    for (const value of [null, 0]) {
      const rows = [...samples, field('C1', 'C', value)];
      const source = { samples: rows, mode: 'specimen' as const, metric: 'hScore' as const };
      expect(compareSampleGroups(groupsFromSamples(source))).toBeNull();
      expect(buildFullReport({...createEmptyProject(), samples: rows}, null, null, source).statistics).toBeNull();
    }
  });
});
