import { describe, expect, it } from 'vitest';
import { measureIfFocus, withIfFocusComparisons } from './if-focus.ts';
import { analyzeIfExperiment, type IfExperimentField } from './if-experiment.ts';
import type { RawIntensityImage } from './if-intensity.ts';

const plane = (pixels: number[]): RawIntensityImage => ({width:32,height:32,channels:1,bitDepth:16,data:Uint16Array.from(pixels)});
const pixels = Array.from({length:1024}, (_, i) => 3000 + ((i*371+(i%7)*907)%1700) + (i%32 < 16 ? 9000 : 0));
function smooth(a: number[]) {
  return a.map((_,i) => {
    const x=i%32, y=Math.floor(i/32);
    let sum=0;
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++)
      sum += a[Math.max(0,Math.min(31,y+dy))*32+Math.max(0,Math.min(31,x+dx))];
    return Math.round(sum/9);
  });
}
function row(id:string, score:number|null, batch='S', ch=0):IfExperimentField {
  return {fieldId:id,group:'A',sample:id,well:'1',source:id,values:{rawMean:42},details:{
    targetSha256:id, targetChannel:ch, sourceChannels:3, bitDepth:16,width:32,height:32,focusBatch:batch,focusSharpness:score,
  }};
}
describe('IF focus review', () => {
  it('measures full-depth data and progressively blurred copies without a display transform', () => {
    const blur = smooth(pixels), moreBlur=smooth(blur);
    const original=measureIfFocus(plane(pixels),0), b=measureIfFocus(plane(blur),0), c=measureIfFocus(plane(moreBlur),0);
    const mean = pixels.reduce((a,b)=>a+b)/pixels.length;
    const independent = pixels.map(p=>(p-mean)**2).reduce((a,b)=>a+b)/pixels.length/mean/65535;
    expect(original.focusVariance).toBeCloseTo(independent,12);
    expect(original.focusSharpness!).toBeGreaterThan(b.focusSharpness!);
    expect(b.focusSharpness!).toBeGreaterThan(c.focusSharpness!);
    expect(measureIfFocus(plane(pixels.map(()=>65535)),0).focusSharpness).toBeNull();
    expect(measureIfFocus(plane(pixels.map((_,i)=>1+i%4)),0).focusSharpness).toBeNull();
    const rgb={...plane(pixels),channels:3 as const,data:Uint16Array.from(pixels.flatMap(v=>[0,v,0]))};
    expect(measureIfFocus(rgb,1)).toEqual(original);
    expect(measureIfFocus(rgb,0).focusVariance).toBeNull();
  });
  it('compares other informative sources only in explicitly comparable series, keeping all measurements', () => {
    const fields=[row('A',1),row('B',1.1),row('Soft',0.2),row('Flat',null),row('New',0.3,'Other'),row('Red',0.4,'S',1),row('Unknown',0.2,'')];
    const report = analyzeIfExperiment(fields,'rawMean',false);
    expect(report.groups[0].n).toBe(fields.length);
    expect(report.fields[2].details).toMatchObject({focusStatus:'low-relative-score',focusPeerCount:2,focusPeerMedian:1.05});
    expect(report.fields.slice(3).map(r=>r.details?.focusStatus)).toEqual(['low-information','few-fields','few-fields','no-batch']);
    expect(withIfFocusComparisons([fields[0],fields[0],fields[2]])[2].details?.focusPeerCount).toBe(1);
  });
});
