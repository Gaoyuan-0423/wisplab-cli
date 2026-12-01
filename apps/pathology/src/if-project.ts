import { array, bool, integer, invalid, nullable, number, record, object, oneOf, string } from './project-archive.ts';
import type { IfField } from './core/if-workflow.ts';

const length = integer(1);
const channel = oneOf(0, 1, 2);
const positive = (v: unknown) => number(v) && Number(v) > 0;
const rect = object({ x: integer(), y: integer(), width: length, height: length });
export const ifFigureSettingsCheck = object({
  selection: record(bool, 3000), crops: record(rect, 3000), white: string, withChart: bool,
}, { physicalCrop: object({widthUm: string, heightUm: string}, {centers: record(object({x: number, y: number}), 3000)}) });
export const ifStatsSettingsCheck = object({
  metric: oneOf('rawMean', 'correctedMean', 'rawIntegrated', 'correctedIntegrated', 'rawPerNucleus', 'perNucleus'),
  confirmedDesign: nullable(string),
});
export const ifFieldCheck = object({
  id: string, fieldId: string, group: string, sample: string, well: string,
  file: integer(0, 2999), channel, background: array(rect, 1000),
  nuclearFile: nullable(integer(0, 2999)), nuclearMode: oneOf('none', 'manual', 'channel', 'file'),
  nuclearChannel: channel, manualCount: nullable(integer()), threshold: nullable(integer(0, 65535)),
  minArea: length, countReviewed: bool, mpp: nullable(positive),
}, { focusBatch: string, focusReview: oneOf('clear', 'suspect') });
export function restoreIfFields(rows: IfField<number>[], getFile: (index: number) => File | null): IfField<File>[] {
  if (new Set(rows.map(f => f.id)).size !== rows.length) invalid();
  return rows.map(f => ({ ...f, file: getFile(f.file) ?? invalid(), nuclearFile: f.nuclearFile === null ? null : getFile(f.nuclearFile) ?? invalid() }));
}
