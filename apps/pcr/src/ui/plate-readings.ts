import { isNtcRow, type AnalysisRow } from '../core/analysis';
import { allWellNames, detectPlateLayout, parseWell, wellName, type PlateLayout } from '../core/plate';
import type { QcFlags } from '../core/types';

export interface PlateReading {
  id: number;
  sample: string;
  target: string;
  cq: number;
  excluded: boolean;
  flags: string[];
  isNtc: boolean;
}
export interface PlateGrid {
  name: string;
  layout: PlateLayout;
  cells: Map<string, PlateReading[]>;
}

export function buildPlateGrids(rows: AnalysisRow[], flags: QcFlags): PlateGrid[] {
  const groups = new Map<string, Map<string, PlateReading[]>>();
  for (const r of rows) {
    const pos = parseWell(r.well);
    if (!pos) continue;
    const name = r.plate || '',
      well = wellName(pos.row, pos.col);
    let cells = groups.get(name);
    if (!cells) {
      cells = new Map();
      groups.set(name, cells);
    }
    const reading = {
      id: r.id,
      sample: r.sample,
      target: r.target,
      cq: r.cq,
      excluded: r.excluded,
      flags: flags[r.id] ?? [],
      isNtc: isNtcRow(r),
    };
    const at = cells.get(well);
    if (at) at.push(reading);
    else cells.set(well, [reading]);
  }
  return [...groups].map(([name, cells]) => ({ name, cells, layout: detectPlateLayout([...cells.keys()])! }));
}

export function sharedCqRange(plates: PlateGrid[], target: string): [number, number] | null {
  let lo = Infinity,
    hi = -Infinity;
  for (const plate of plates)
    for (const values of plate.cells.values())
      for (const value of values) {
        if (value.target !== target || !Number.isFinite(value.cq)) continue;
        lo = Math.min(lo, value.cq);
        hi = Math.max(hi, value.cq);
      }
  return lo === Infinity ? null : [lo, hi];
}

export function cqColor(cq: number, range: [number, number]): string {
  const q = range[0] === range[1] ? 0.5 : (cq - range[0]) / (range[1] - range[0]);
  // Darker teal for lower Cq, with numeric readings shown in every populated well.
  const blend = (dark: number, pale: number) => Math.round(dark + (pale - dark) * q);
  return `rgb(${blend(18, 235)},${blend(92, 248)},${blend(99, 246)})`;
}

export function plateReadingRows(plates: PlateGrid[], target: string): (string | number)[][] {
  // CSV labels may contain leading controls that spreadsheets ignore before a formula.
  // eslint-disable-next-line no-control-regex
  const safe = (s: string) => (/^[\s\u0000-\u001f]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s) ? "'" + s : s);
  const out: (string | number)[][] = [];
  for (const plate of plates)
    for (const well of allWellNames(plate.layout)) {
      for (const r of plate.cells.get(well) ?? []) {
        if (r.target !== target) continue;
        out.push([
          safe(plate.name),
          well,
          r.id,
          safe(r.sample),
          safe(r.target),
          Number.isFinite(r.cq) ? r.cq : '',
          Number.isFinite(r.cq) ? 1 : 0,
          r.excluded ? 1 : 0,
          r.isNtc ? 1 : 0,
          r.flags.length ? 1 : 0,
        ]);
      }
    }
  return out;
}
