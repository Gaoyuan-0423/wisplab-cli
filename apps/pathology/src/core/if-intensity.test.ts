import { describe, expect, it } from 'vitest';
import { assertMatchingIntensityFields, decodeIntensityImage, makeIntensityPreview, measureIntensity, segmentIntensityNuclei } from './if-intensity.ts';

// Tiny external fixtures written by Pillow (16-bit RGB PNG follows the PNG wire format).
const png16 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACEAAAAADoj+WFAAAAFElEQVR4nGNgYGQEIeYX///9/w8ADsME68+0tVYAAAAASUVORK5CYII=';
const tiff16be = 'TU0AKgAAAAgACQEAAAQAAAABAAAAAwEBAAQAAAABAAAAAgECAAMAAAABABAAAAEDAAMAAAABAAEAAAEGAAMAAAABAAEAAAERAAQAAAABAAAAegEWAAQAAAABAAAAAgEXAAQAAAABAAAADAEcAAMAAAABAAEAAAAAAAAAAQEAAQED6P/+//8=';
const tiff16le = 'SUkqABwAAAB4nGNkYGBkZHzB/O////8AD6EE6wkAAAEDAAEAAAADAAAAAQEDAAEAAAACAAAAAgEDAAEAAAAQAAAAAwEDAAEAAAAIAAAABgEDAAEAAAABAAAAEQEEAAEAAAAIAAAAFgEDAAEAAAACAAAAFwEEAAEAAAAUAAAAHAEDAAEAAAABAAAAAAAAAA==';
const packed8 = 'SUkqABAAAAACCh43AgDI/wkAAAEDAAEAAAADAAAAAQEDAAEAAAACAAAAAgEDAAEAAAAIAAAAAwEDAAEAAAAFgAAABgEDAAEAAAABAAAAEQEEAAEAAAAIAAAAFgEDAAEAAAACAAAAFwEEAAEAAAAIAAAAHAEDAAEAAAABAAAAAAAAAA==';
const lzwRgb = 'SUkqABIAAACAAFAP8BA8IQEACgAAAQMAAQAAAAIAAAABAQMAAQAAAAEAAAACAQMAAwAAAJAAAAADAQMAAQAAAAUAAAAGAQMAAQAAAAIAAAARAQQAAQAAAAgAAAAVAQMAAQAAAAMAAAAWAQMAAQAAAAEAAAAXAQQAAQAAAAkAAAAcAQMAAQAAAAEAAAAAAAAACAAIAAgA';
const pngRgb = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGNgbPjPxC8AAAa9AaKTeH4RAAAAAElFTkSuQmCC';
const png16rgb = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABEAIAAAAr0DSeAAAAFUlEQVR4nGNgYGRkPMDw/z8DM/sFABIHA5xr22uFAAAAAElFTkSuQmCC';
const raw = (b64: string) => decodeIntensityImage(Buffer.from(b64, 'base64'));

describe('raw fluorescence decoding', () => {
  it.each([png16, tiff16be, tiff16le])('preserves every 16-bit value in a single grayscale plane', file => {
    const im = raw(file);
    expect(im).toMatchObject({width: 3, height: 2, channels: 1, bitDepth: 16});
    expect([...im.data]).toEqual([1,256,257,1000,65534,65535]);
  });
  it.each([lzwRgb, pngRgb])('retains RGB order and values', file => {
    const im = raw(file);
    expect(im.channels).toBe(3);
    expect([...im.data]).toEqual([1,128,255,2,15,16]);
    expect(measureIntensity(im, {channel: 1}).mean).toBe(71.5);
  });
  it('retains 16-bit RGB samples and renders a separate grayscale channel preview', () => {
    const im = raw(png16rgb);
    expect([...im.data]).toEqual([1,257,49152,65535,3,2000]);
    expect([...makeIntensityPreview(im, 1)]).toEqual([1,1,1,255,0,0,0,255]);
    expect([...makeIntensityPreview(im)]).toEqual([0,1,191,255,255,0,8,255]);
  });
  it('decodes all five PNG row filters and multistrip RGB16 TIFF horizontal prediction', () => {
    const filtered = raw('iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAAAAAClGgl+AAAAHElEQVR4nGNgZOZk5BaUZ2LR4GaOPf6WZY7TRwAVqgRq2oYY7gAAAABJRU5ErkJggg==');
    expect([...filtered.data]).toEqual([1,3,9,11,28,59,15,68,70,100,27,29,0,66,51]);
    const tiff = raw('SUkqAAgAAAALAAABAwABAAAAAgAAAAEBAwABAAAAAgAAAAIBAwADAAAAkgAAAAMBAwABAAAACAAAAAYBAwABAAAAAgAAABEBBAACAAAAmAAAABUBAwABAAAAAwAAABYBAwABAAAAAQAAABcBBAACAAAAoAAAABwBAwABAAAAAQAAAD0BAwABAAAAAgAAAAAAAAAQABAAEACoAAAAvAAAABQAAAAUAAAAeJxLYXjB/P8/P4MEDxMDAB26A4N4nEthOMHw7/+c/xb/mRgAJ/kF/g==');
    expect([...tiff.data]).toEqual([100,1000,65535,115,4096,1,100,200,65534,0,0,0]);
  });
  it('discards only a fully opaque alpha channel and rejects transparency', () => {
    expect([...raw('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGNkZGL+z8LCwgAABVkBE0zeW5kAAAAASUVORK5CYII=').data]).toEqual([1,2,3,5,6,7]);
    expect(() => raw('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGNkZGL+z8LC8hEABkoCBIgcSzYAAAAASUVORK5CYII=')).toThrow(/alpha/);
    expect(() => raw('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAAAAADRSSBWAAAAAnRSTlMAAQGU/a4AAAALSURBVHicY2RkBAAACQAELsQjxQAAAABJRU5ErkJggg==')).toThrow(/transparent/);
  });
  it('decodes PackBits without altering intensities', () => {
    expect([...raw(packed8).data]).toEqual([10,30,55,0,200,255]);
  });
  it('rejects multi-page TIFFs, unsupported compression and truncated/corrupt images', () => {
    const bytes = Buffer.from(tiff16be,'base64');
    const nextDirectory = 8 + 2 + bytes.readUInt16BE(8) * 12;
    const multi = Buffer.from(bytes);
    multi.writeUInt32BE(8,nextDirectory);
    expect(() => decodeIntensityImage(multi)).toThrow(/multi-page/);
    const jpeg = Buffer.from(bytes);
    for (let i = 10; i < nextDirectory; i += 12) if (jpeg.readUInt16BE(i) === 259) jpeg.writeUInt16BE(7,i+8);
    expect(() => decodeIntensityImage(jpeg)).toThrow(/compression/);
    expect(() => decodeIntensityImage(Buffer.from([255,216,255,224]))).toThrow(/TIFF or PNG/);
    const oversized = Buffer.from(bytes);
    oversized.writeUInt32BE(40_000, 18); // LONG TIFF ImageWidth in the first IFD entry
    expect(() => decodeIntensityImage(oversized)).toThrow(/exceeds/);
    expect(() => decodeIntensityImage(bytes.subarray(0,bytes.length-2))).toThrow(/truncated/);
    const brokenPng = Buffer.from(png16,'base64');
    brokenPng[42] ^= 1;
    expect(() => decodeIntensityImage(brokenPng)).toThrow(/checksum/);
  });
});

describe('field-level measurements on the original grid', () => {
  it('counts saturation, unions overlapping background rectangles and preserves negative corrections', () => {
    const im = raw(png16);
    const res = measureIntensity(im, {nucleiCount: 2, background: [
      {x: 0, y: 1, width: 2, height: 1}, {x: 1,y: 1,width: 2,height: 1},
    ]});
    const sum = 132583, background = (1000 + 65534 + 65535)/3;
    expect(res).toMatchObject({pixelCount: 6, integrated: sum, mean: sum/6, saturatedPixels: 1, saturationFraction: 1/6,
      backgroundPixels: 3, backgroundMean: background, correctedMean: sum/6-background, correctedIntegrated: sum - 6*background,
      perNucleus: (sum - 6*background)/2});
  });
  it('distinguishes missing and zero counts and refuses out-of-grid rectangles/invalid channels', () => {
    const im = raw(png16);
    expect(measureIntensity(im)).toMatchObject({nucleiCount: null, perNucleus: null, backgroundMean: null});
    expect(measureIntensity(im,{nucleiCount: 0})).toMatchObject({nucleiCount: 0, perNucleus: null});
    expect(() => measureIntensity(im,{nucleiCount: -1})).toThrow();
    expect(() => measureIntensity(im,{channel: 2})).toThrow();
    expect(() => measureIntensity(im,{background: [{x: 2, y: 1, width: 2, height: 1}]})).toThrow();
    expect(() => assertMatchingIntensityFields(im, raw(pngRgb))).toThrow();
  });
  it('uses original-unit Otsu, 8-connectivity and area filtering including border nuclei', () => {
    const image = {width: 5, height: 3, channels: 1 as const, bitDepth: 16 as const, data: Uint16Array.from([
      1201,1201,1200,1200,1201,
      1200,1200,1201,1200,1200,
      1200,1200,1200,1200,1201,
    ])};
    const found = segmentIntensityNuclei(image,{minArea: 2});
    expect(found.threshold).toBe(1200);
    expect(found.count).toBe(1);
    expect(found.objects[0]).toEqual({id:1,area:3,centroidX:1,centroidY:1/3,bounds:{x:0,y:0,width:3,height:2}});
    expect([...found.mask]).toEqual([1,1,0,0,0,0,0,1,0,0,0,0,0,0,0]);
    expect(segmentIntensityNuclei(image,{threshold:1201}).count).toBe(0);
    expect(segmentIntensityNuclei({...image, data:new Uint16Array(15).fill(25)}).count).toBe(0);
  });
});
