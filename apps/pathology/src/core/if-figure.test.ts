import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { defaultFigureSelection, figureScaleBar, fullField, ifFigurePptx, ifFigureSvg, layoutIfFigure, renderIfFigurePixels } from './if-figure.ts';
import type { IfFigureField } from './if-figure.ts';

const target = { image: { width: 2, height: 2, bitDepth: 16 as const, channels: 1 as const, data: new Uint16Array([0, 257, 2570, 65535]) }, channel: 0 as const, source: 'probe.tif' };
const nuclei = { image: { width: 2, height: 2, bitDepth: 8 as const, channels: 1 as const, data: Uint8Array.from([100, 90, 80, 70]) }, channel: 0 as const, source: 'DAPI.tif' };
const field: IfFigureField = { id: '1', sample: 'S1', group: '组<&1', field: 'F1', target, nuclei };
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

describe('IF figure source fidelity and export', () => {
  it('uses the identical raw ROI and fixed linear window for each channel and their merge', () => {
    const right = { x: 1, y: 0, width: 1, height: 2 };
    expect([...renderIfFigurePixels(field, 'target', right, 1).rgba]).toEqual([0,1,0,255,0,255,0,255]);
    expect([...renderIfFigurePixels(field, 'nuclei', right, 1).rgba]).toEqual([0,0,90,255,0,0,70,255]);
    expect([...renderIfFigurePixels(field, 'merge', right, 1).rgba]).toEqual([0,1,90,255,0,255,70,255]);
    expect([...renderIfFigurePixels(field, 'source', fullField(field), 1, 1).rgba]).toEqual([66,66,66,255]);
    expect(() => renderIfFigurePixels(field, 'merge', { ...right, x: 2 }, 1)).toThrow(/ROI/);
    expect(() => renderIfFigurePixels({ ...field, nuclei: undefined }, 'merge', right, 1)).toThrow(/Missing/);
    expect(() => renderIfFigurePixels({ ...field, nuclei: { ...nuclei, image: { ...nuclei.image, height: 1 } } }, 'merge', right, 1)).toThrow(/dimensions/);
  });
  it('selects typical measured fields by group and only draws physically calibrated scale bars', () => {
    const values = [10, 45, 3, 12, 100];
    const choices = values.map((value,i) => ({ ...field, id: String(i), value }));
    expect(defaultFigureSelection([...choices, {...field,group:'B',id:'B1'}])).toEqual(['3', 'B1']);
    expect(figureScaleBar(400, 0.5)).toEqual({ lengthUm: 50, widthFraction: 0.25 });
    expect(figureScaleBar(200, 0.5)).toEqual({ lengthUm: 20, widthFraction: 0.2 });
    expect(figureScaleBar(400)).toBeUndefined();
    expect(figureScaleBar(400, NaN)).toBeUndefined();
  });
  it('exports individually editable objects, source notes and pagination matching the preview', async () => {
    const row = { field, crop: fullField(field), mpp: 1, images: { target: png, nuclei: png, merge: png } };
    const pages = layoutIfFigure([row, row, row, { ...row, mpp: undefined }], 'zh', 1, { png, width: 1, height: 1, label: 'Independent samples' });
    expect(pages).toHaveLength(2);
    expect(pages[0].objects.filter(x => x.kind === 'bar')).toHaveLength(9);
    expect(pages[1].objects.filter(x => x.kind === 'bar')).toHaveLength(0);
    expect(ifFigureSvg(pages[0])).toContain('组&lt;&amp;1');
    const file = await ifFigurePptx(pages);
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const slide = strFromU8(entries['ppt/slides/slide1.xml']);
    expect(slide.match(/<p:pic>/g)).toHaveLength(10);
    expect(slide).toContain('<a:t>目标通道</a:t>');
    expect(slide).toContain('<a:t>0.5 µm</a:t>');
    const notes = strFromU8(entries['ppt/notesSlides/notesSlide1.xml']);
    expect(notes).toContain('probe.tif');
    expect(notes).toContain('DAPI.tif');
    expect(notes).toContain('micrometersPerPixel');
    expect(entries['ppt/slides/slide2.xml']).toBeDefined();
  });
});
