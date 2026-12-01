import { withIfFocusComparisons } from './if-focus.ts';
import { holm, mean, sd, welchTTest } from './stats.ts';

export const ifMetrics = ['rawMean', 'correctedMean', 'rawIntegrated', 'correctedIntegrated', 'rawPerNucleus', 'perNucleus'] as const;
export type IfMetric = (typeof ifMetrics)[number];

export interface IfStatsSettings {
  metric: IfMetric;
  confirmedDesign: string | null;
}

export interface IfExperimentField {
  fieldId: string;
  group: string;
  sample: string;
  well: string;
  source: string;
  values: Partial<Record<IfMetric, number | null>>;
  details?: Record<string, string | number | boolean | null>;
}

export type IfDiagnosticCode =
  | 'missingIdentity' | 'duplicateField' | 'duplicateSource' | 'missingValue'
  | 'mixedDepth' | 'sharedSample' | 'independence' | 'fewGroups' | 'fewSamples' | 'zeroVariance';
export interface IfDiagnostic { code: IfDiagnosticCode; ids: string[] }

export interface IfWell {
  group: string;
  sample: string;
  well: string;
  fields: string[];
  value: number | null;
}
export interface IfSample {
  group: string;
  sample: string;
  wells: string[];
  fieldCount: number;
  value: number | null;
}
export interface IfGroup {
  group: string;
  samples: IfSample[];
  n: number;
  mean: number | null;
  sd: number | null;
}
export interface IfComparison {
  groupA: string;
  groupB: string;
  difference: number;
  t: number | null;
  df: number | null;
  p: number | null;
  adjustedP: number | null;
}
export interface IfExperiment {
  fields: IfExperimentField[];
  metric: IfMetric;
  independentSamples: boolean;
  wells: IfWell[];
  samples: IfSample[];
  groups: IfGroup[];
  comparisons: IfComparison[];
  diagnostics: IfDiagnostic[];
}

/** Equal weights within a well, then equal weights for wells within each sample.
 * An incomplete well/sample has no summary value; missing observations are never replaced with zero.
 */
export function analyzeIfExperiment(
  fields: IfExperimentField[], metric: IfMetric, independentSamples = false,
): IfExperiment {
  if (!ifMetrics.includes(metric)) throw new Error('Invalid IF intensity metric');
  const diagnostics: IfDiagnostic[] = [];
  const wellsByKey = new Map<string, IfWell>();
  const fieldIds = new Set<string>();
  const sourceFields = new Map<string, string>();
  const invalidFields = new Set<string>();
  const sampleGroups = new Map<string, string>();
  const bitDepths = new Set<number>();
  const groupedValues = new Map<string, number[]>();
  const groupNames = new Set<string>();
  for (const field of fields) {
    const group = field.group.trim();
    const sample = field.sample.trim();
    const well = field.well.trim();
    const fieldId = field.fieldId.trim();
    if (group) groupNames.add(group);
    if (!fieldId || !group || !sample || !well || !field.source.trim()) {
      diagnostics.push({ code: 'missingIdentity', ids: [fieldId || field.source] });
      invalidFields.add(fieldId);
    }
    if (fieldIds.has(fieldId)) {
      diagnostics.push({ code: 'duplicateField', ids: [fieldId] });
      invalidFields.add(fieldId);
    }
    fieldIds.add(fieldId);
    const sourceHash = field.details?.targetSha256;
    if (typeof sourceHash === 'string' && sourceHash) {
      const previous = sourceFields.get(sourceHash);
      if (previous !== undefined) {
        diagnostics.push({ code: 'duplicateSource', ids: [previous, fieldId] });
        invalidFields.add(previous);
        invalidFields.add(fieldId);
      } else sourceFields.set(sourceHash, fieldId);
    }
    const depth = field.details?.bitDepth;
    if (typeof depth === 'number') bitDepths.add(depth);
    const value = field.values[metric];
    if (typeof value !== 'number' || !Number.isFinite(value)) diagnostics.push({ code: 'missingValue', ids: [fieldId] });
    if (!group || !sample || !well) continue;
    const previousGroup = sampleGroups.get(sample);
    if (previousGroup !== undefined && previousGroup !== group) {
      diagnostics.push({ code: 'sharedSample', ids: [sample, previousGroup, group] });
    } else sampleGroups.set(sample, group);
    const key = JSON.stringify([group, sample, well]);
    if (!wellsByKey.has(key)) {
      wellsByKey.set(key, { group, sample, well, fields: [], value: null });
      groupedValues.set(key, []);
    }
    wellsByKey.get(key)!.fields.push(fieldId);
    if (typeof value === 'number' && Number.isFinite(value)) groupedValues.get(key)!.push(value);
  }
  if (bitDepths.size > 1) diagnostics.push({ code: 'mixedDepth', ids: Array.from(bitDepths, String) });
  const samplesByKey = new Map<string, IfWell[]>();
  for (const [key, well] of wellsByKey) {
    const values = groupedValues.get(key)!;
    const complete = values.length === well.fields.length && !well.fields.some((id) => invalidFields.has(id));
    well.value = complete && bitDepths.size <= 1 ? mean(values) : null;
    const sampleKey = JSON.stringify([well.group, well.sample]);
    if (!samplesByKey.has(sampleKey)) samplesByKey.set(sampleKey, []);
    samplesByKey.get(sampleKey)!.push(well);
  }
  const samples: IfSample[] = [];
  for (const wells of samplesByKey.values()) {
    const values = wells.flatMap((well) => well.value === null ? [] : [well.value]);
    samples.push({
      group: wells[0].group, sample: wells[0].sample, wells: wells.map((w) => w.well),
      fieldCount: wells.reduce((n, well) => n + well.fields.length, 0),
      value: values.length === wells.length ? mean(values) : null,
    });
  }
  const groups = Array.from(groupNames, (group): IfGroup => {
    const members = samples.filter((s) => s.group === group);
    const values = members.flatMap((s) => s.value === null ? [] : [s.value]);
    return { group, samples: members, n: values.length, mean: values.length ? mean(values) : null, sd: values.length >= 2 ? sd(values) : null };
  });
  if (!independentSamples) diagnostics.push({ code: 'independence', ids: [] });
  if (groups.length < 2) diagnostics.push({ code: 'fewGroups', ids: [] });
  for (const group of groups) if (group.n < 2) diagnostics.push({ code: 'fewSamples', ids: [group.group] });

  const comparisons: IfComparison[] = [];
  if (diagnostics.length === 0) {
    for (const [i, a] of groups.entries()) {
      for (const b of groups.slice(i + 1)) {
        const difference = a.mean! - b.mean!;
        const base = { groupA: a.group, groupB: b.group, difference };
        if (a.sd === 0 && b.sd === 0) {
          diagnostics.push({ code: 'zeroVariance', ids: [a.group, b.group] });
          comparisons.push({ ...base, t: null, df: null, p: null, adjustedP: null });
        } else {
          const { t, df, p } = welchTTest(a.samples.map((s) => s.value!), b.samples.map((s) => s.value!));
          comparisons.push({ ...base, t, df, p, adjustedP: null });
        }
      }
    }
    if (groups.length > 2) {
      // A non-estimable contrast retains its place in the planned family of all pairs.
      const adjusted = holm(comparisons.map((c) => c.p ?? 1));
      comparisons.forEach((c, index) => { if (c.p !== null) c.adjustedP = adjusted[index]; });
    }
  }
  return { fields: withIfFocusComparisons(fields), metric, independentSamples, wells: [...wellsByKey.values()], samples, groups, comparisons, diagnostics };
}
