import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { type IntensityRect, type RawIntensityImage } from '../core/if-intensity.ts';
import type { IfChannel } from '../core/if-workflow.ts';

interface Props {
  image: RawIntensityImage; channel: IfChannel; rectangles: IntensityRect[];
  mask?: Uint8Array; onAdd?: (rect: IntensityRect) => void; label: string;
}
export function IfFieldCanvas({ image, channel, rectangles, mask, onAdd, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<IntensityRect | null>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    // Render a bounded preview. All selections and scientific measurements use source coordinates.
    const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(image.width * scale)), h = Math.max(1, Math.round(image.height * scale));
    context.canvas.width = w; context.canvas.height = h;
    const display = context.createImageData(w, h);
    let peak = 1;
    for (let k = channel; k < image.data.length; k += image.channels) peak = Math.max(peak, image.data[k]);
    for (let j = 0; j < h; j++) {
      const y = Math.floor(j * image.height / h);
      for (let i = 0; i < w; i++) {
        const index = y * image.width + Math.floor(i * image.width / w);
        const offset = (j * w + i) * 4;
        const value = Math.round(image.data[index * image.channels + channel] * 255 / peak);
        display.data[offset] = value;
        display.data[offset + 1] = mask?.[index] ? 255 : value;
        display.data[offset + 2] = mask?.[index] ? Math.round(value / 2) : value;
        display.data[offset + 3] = 255;
      }
    }
    context.putImageData(display, 0, 0);
  }, [image, channel, mask]);

  function point(e: PointerEvent<SVGSVGElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(image.width, Math.round((e.clientX - bounds.left) * image.width / bounds.width))),
      y: Math.max(0, Math.min(image.height, Math.round((e.clientY - bounds.top) * image.height / bounds.height))),
    };
  }
  function bounds(e: PointerEvent<SVGSVGElement>) {
    const end = point(e), from = start.current!;
    return { x: Math.min(from.x, end.x), y: Math.min(from.y, end.y), width: Math.abs(end.x - from.x), height: Math.abs(end.y - from.y) };
  }
  return <div className="if-image-frame" style={{ aspectRatio: image.width / image.height }}>
    <canvas ref={canvas} role="img" aria-label={label}/>
    <svg aria-hidden="true" viewBox={`0 0 ${image.width} ${image.height}`} preserveAspectRatio="none"
      style={{ cursor: onAdd ? 'crosshair' : 'default', touchAction: onAdd ? 'none' : 'auto' }}
      onPointerDown={e => {
        if (!onAdd || e.button !== 0) return;
        start.current = point(e); e.currentTarget.setPointerCapture(e.pointerId); setDrag(null);
      }} onPointerMove={e => { if (start.current) setDrag(bounds(e)); }}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      onPointerUp={e => {
        if (!start.current) return;
        const rect = bounds(e); start.current = null; setDrag(null);
        if (rect.width && rect.height) onAdd?.(rect);
      }}>
      {[...rectangles, ...(drag ? [drag] : [])].map((r, i) =>
        <rect key={i} {...r} fill="none" stroke="#30eff4" vectorEffect="non-scaling-stroke" strokeWidth="2"/>)}
    </svg>
  </div>;
}
