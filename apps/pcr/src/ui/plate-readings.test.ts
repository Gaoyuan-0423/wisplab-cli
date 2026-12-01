import { expect, it } from 'vitest';
import type { AnalysisRow } from '../core/analysis';
import { buildPlateGrids, cqColor, plateReadingRows, sharedCqRange } from './plate-readings';

it('keeps multiplexed and repeated same-well readings, statuses, and shared raw Cq scale', () => {
  const make = (
    id: number,
    plate: string,
    well: string,
    target: string,
    cq: number,
    patch: Partial<AnalysisRow> = {},
  ): AnalysisRow => ({
    id,
    plate,
    well,
    target,
    cq,
    group: '',
    pairId: '',
    sample: '=user',
    task: '',
    quantity: NaN,
    excluded: false,
    ...patch,
  });
  const rows = [
    make(1, 'P1', 'A01', 'X', 21.12345),
    make(2, 'P1', 'a1', 'Y', 5),
    make(3, 'P1', 'A1', 'X', 22.5, { excluded: true }),
    make(4, 'P2', 'A1', 'X', 31, { task: 'NTC' }),
    make(5, 'P2', 'A2', 'X', NaN),
    make(6, 'P2', 'A3', 'Y', 5),
    make(7, 'P2', 'invalid', 'X', -1),
  ];
  const plates = buildPlateGrids(rows, { 3: ['warning'] });
  expect(plates[0].cells.get('A1')?.map((v) => v.id)).toEqual([1, 2, 3]);
  expect(sharedCqRange(plates, 'X')).toEqual([21.12345, 31]);
  expect(sharedCqRange(plates, 'Y')).toEqual([5, 5]);
  expect(sharedCqRange(plates, 'absent')).toBeNull();
  expect(cqColor(5, [5, 5])).not.toContain('NaN');
  const out = plateReadingRows(plates, 'X');
  expect(out).toEqual([
    ['P1', 'A1', 1, "'=user", 'X', 21.12345, 1, 0, 0, 0],
    ['P1', 'A1', 3, "'=user", 'X', 22.5, 1, 1, 0, 1],
    ['P2', 'A1', 4, "'=user", 'X', 31, 1, 0, 1, 0],
    ['P2', 'A2', 5, "'=user", 'X', '', 0, 0, 0, 0],
  ]);
});
