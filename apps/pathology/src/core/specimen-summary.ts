import type { MetricKey, SampleRecord, ValueGroup } from './types';

export interface SpecimenValue {
  specimenId: string;
  group: string;
  fields: number;
  mean: number;
}

export function summarizeSpecimens(samples: SampleRecord[], metric: MetricKey) {
  const units = new Map<string, { group: string; values: number[] }>();
  const byGroup = new Map<string, number[]>();
  const profiles = new Set(samples.flatMap(field => field.profileId ? [field.profileId] : []));
  let missing = false;
  let crossGroup = false;
  for (const field of samples) {
    const id = field.specimenId?.trim();
    const group = field.group.trim();
    if (!id || !group) { missing = true; continue; }
    if (!byGroup.has(group)) byGroup.set(group, []);
    const unit = units.get(id) ?? { group, values: [] };
    if (group !== unit.group) crossGroup = true;
    units.set(id, unit);
    const value = field.metrics[metric];
    if (typeof value === 'number' && Number.isFinite(value)) unit.values.push(value);
  }
  const issues: ('incomplete' | 'cross-group' | 'mixed-stains')[] = [];
  if (missing) issues.push('incomplete');
  if (crossGroup) issues.push('cross-group');
  if (profiles.size > 1) issues.push('mixed-stains');
  const specimens: SpecimenValue[] = [];
  if (!issues.length) {
    for (const [specimenId, { group, values }] of units) {
      if (!values.length) continue;
      const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
      specimens.push({ specimenId, group, fields: values.length, mean });
      byGroup.get(group)!.push(mean);
    }
  }
  const groups: ValueGroup[] = issues.length ? [] : Array.from(byGroup, ([name, values]) => ({ name, values }));
  return { issues, specimens, groups };
}
