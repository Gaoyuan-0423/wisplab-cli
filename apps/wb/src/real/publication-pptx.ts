import { decode as decodePng, encode as encodePng } from "fast-png";

type Box = { x: number; y: number; w: number; h: number };
type Item = Box &
  (
    | {
        kind: "text";
        text: string;
        fontSize: number;
        spacing: number;
        color: string;
        bold: boolean;
        align: "left" | "center" | "right";
        name: string;
      }
    | { kind: "image"; data: string; name: string }
    | {
        kind: "rect";
        fill: string | null;
        stroke: string | null;
        strokeWidth: number;
      }
  );
type Block = { top: number; bottom: number; items: Item[] };
type Section = { top: number; bottom: number; blocks: Block[] };
const maxInches = 55.9; // PowerPoint supports 1–56 inches per slide dimension.

function invalid(detail: string): never {
  throw new Error(
    "无法导出此图版 / Invalid figure for PowerPoint (" + detail + ")",
  );
}
function attr(node: Element, key: string, fallback?: number): number {
  const value = node.getAttribute(key);
  if (value === null && fallback !== undefined) return fallback;
  if (value === null || !value.trim() || !Number.isFinite(Number(value)))
    invalid(key);
  return Number(value);
}
function viewBox(node: Element): Box {
  const v = (node.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  if (v.length !== 4 || !v.every(Number.isFinite) || v[2] <= 0 || v[3] <= 0)
    invalid("viewBox");
  return { x: v[0], y: v[1], w: v[2], h: v[3] };
}
function color(value: string | null, fallback: string | null): string | null {
  if (value === "none") return null;
  if (!value) return fallback;
  if (value === "white") return "FFFFFF";
  if (value === "black") return "000000";
  const hex = value.replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(hex)) return hex;
  if (/^[0-9a-f]{3}$/i.test(hex))
    return hex
      .split("")
      .map((c) => c + c)
      .join("");
  return fallback;
}
function pngData(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 16384)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
  return "data:image/png;base64," + btoa(parts.join(""));
}

/** Extract the exact display pixels inside the SVG crop, without interpolating or re-quantifying. */
export function cropBlotPreview(
  source: ReturnType<typeof decodePng>,
  box: Box,
): string {
  if (
    source.depth !== 8 ||
    source.palette ||
    ![1, 2, 3, 4].includes(source.channels) ||
    ![box.x, box.y, box.w, box.h].every(Number.isSafeInteger) ||
    box.x < 0 ||
    box.y < 0 ||
    box.w < 1 ||
    box.h < 1 ||
    box.x + box.w > source.width ||
    box.y + box.h > source.height
  )
    invalid("original pixel crop");
  const stride = box.w * source.channels;
  const pixels = new Uint8Array(stride * box.h);
  for (let y = 0; y < box.h; y++) {
    const start = ((box.y + y) * source.width + box.x) * source.channels;
    pixels.set(source.data.subarray(start, start + stride), y * stride);
  }
  return pngData(
    encodePng({
      width: box.w,
      height: box.h,
      depth: 8,
      channels: source.channels,
      data: pixels,
    }),
  );
}

/** Only split at gaps between blocks. A chart spanning several rows keeps those rows together. */
export function publicationSlideSections(
  blocks: Block[],
  height: number,
  unitsPerInch: number,
): Section[] {
  if (!blocks.length || !(height > 0) || !(unitsPerInch > 0))
    invalid("empty or invalid page");
  if (height <= maxInches * unitsPerInch)
    return [{ top: 0, bottom: height, blocks }];
  const clusters: Section[] = [];
  for (const block of [...blocks].sort((a, b) => a.top - b.top)) {
    const last = clusters.at(-1);
    if (last && block.top <= last.bottom) {
      last.bottom = Math.max(last.bottom, block.bottom);
      last.blocks.push(block);
    } else
      clusters.push({ top: block.top, bottom: block.bottom, blocks: [block] });
  }
  const cuts = [
    0,
    ...clusters.slice(1).map((b, i) => (clusters[i].bottom + b.top) / 2),
    height,
  ];
  const pages: Section[] = [];
  for (let i = 0; i < clusters.length; i++) {
    const previous = pages.at(-1);
    if (previous && cuts[i + 1] - previous.top <= maxInches * unitsPerInch) {
      previous.bottom = cuts[i + 1];
      previous.blocks.push(...clusters[i].blocks);
    } else
      pages.push({
        top: cuts[i],
        bottom: cuts[i + 1],
        blocks: [...clusters[i].blocks],
      });
  }
  return pages;
}

function textItem(
  node: Element,
  context: CanvasRenderingContext2D,
  canvasWidth: number,
): Item | null {
  const fontSize = attr(node, "font-size", 16);
  const spans = Array.from(node.children);
  if (spans.some((s) => s.localName !== "tspan")) invalid("text markup");
  const lines = spans.length
    ? spans.map((s) => s.textContent ?? "")
    : [node.textContent ?? ""];
  if (!lines.some((line) => line.trim())) return null;
  const x = attr(node, "x", 0);
  const bold = /^(bold|[6-9]00)$/.test(node.getAttribute("font-weight") ?? "");
  context.font = (bold ? "bold " : "") + fontSize + "px Arial,sans-serif";
  const lineWidth =
    Math.max(...lines.map((s) => context.measureText(s).width)) +
    fontSize * 0.3;
  const anchor = node.getAttribute("text-anchor");
  const align =
    anchor === "middle" ? "center" : anchor === "end" ? "right" : "left";
  const left = Math.max(
    0,
    align === "center"
      ? x - lineWidth / 2
      : align === "right"
        ? x - lineWidth
        : x,
  );
  const spacing =
    spans.length >= 2 ? attr(spans[1], "dy", fontSize * 1.4) : fontSize * 1.2;
  const ascent =
    context.measureText("Mg").fontBoundingBoxAscent || fontSize * 0.9;
  const text = lines.join("\n");
  const lane = node.closest("[data-lane]")?.getAttribute("data-lane");
  return {
    kind: "text",
    text,
    fontSize,
    bold,
    align,
    spacing,
    color: color(node.getAttribute("fill"), "17212B")!,
    name: lane ? "Lane " + lane + " · " + lines[0] : lines[0],
    x: left,
    y: attr(node, "y", 0) - ascent,
    w: Math.max(1, Math.min(canvasWidth - left, lineWidth)),
    h: fontSize * 1.25 + (lines.length - 1) * spacing,
  };
}

function readFigure(svg: string) {
  const dom = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = dom.documentElement;
  if (
    root.localName !== "svg" ||
    dom.querySelector("parsererror") ||
    dom.doctype
  )
    invalid("SVG");
  const box = viewBox(root);
  if (box.x !== 0 || box.y !== 0) invalid("canvas origin");
  const widthAttr = root.getAttribute("width") || "";
  const physical = /^(\d+(?:\.\d+)?)mm$/.exec(widthAttr);
  const widthInches = physical ? Number(physical[1]) / 25.4 : box.w / 96;
  if (!(widthInches > 0)) invalid("physical width");
  const context = document.createElement("canvas").getContext("2d");
  if (!context) invalid("text measurement");
  const sources = new Map<string, ReturnType<typeof decodePng>>();
  const blocks: Block[] = [];
  function collect(node: Element, items: Item[]) {
    if (["title", "metadata", "desc"].includes(node.localName)) return;
    if (node.hasAttribute("transform")) invalid("unhandled transform");
    if (node.localName === "g") {
      for (const child of node.children) collect(child, items);
      return;
    }
    if (node.localName === "text") {
      const item = textItem(node, context!, box.w);
      if (item) items.push(item);
      return;
    }
    if (node.localName === "rect") {
      if (node.parentElement === root && node.getAttribute("width") === "100%")
        return;
      const rect = {
        x: attr(node, "x", 0),
        y: attr(node, "y", 0),
        w: attr(node, "width"),
        h: attr(node, "height"),
      };
      items.push({
        ...rect,
        kind: "rect",
        fill: color(node.getAttribute("fill"), "000000"),
        stroke: color(node.getAttribute("stroke"), null),
        strokeWidth: attr(node, "stroke-width", 1),
      });
      return;
    }
    if (node.localName !== "svg") invalid(node.localName);
    const bounds = {
      x: attr(node, "x", 0),
      y: attr(node, "y", 0),
      w: attr(node, "width"),
      h: attr(node, "height"),
    };
    const nested = viewBox(node);
    if (!(bounds.w > 0 && bounds.h > 0)) invalid("image size");
    const img = node.querySelector(":scope > image");
    if (!img) invalid("embedded image");
    const data =
      img.getAttribute("href") ??
      img.getAttributeNS("http://www.w3.org/1999/xlink", "href") ??
      "";
    if (node.hasAttribute("data-publication-chart")) {
      if (!/^data:image\/(svg\+xml|png);base64,/.test(data))
        invalid("embedded chart");
      // Nested SVG viewports may letterbox a chart; preserve the image's intrinsic aspect ratio.
      const scale = Math.min(bounds.w / nested.w, bounds.h / nested.h);
      const w = nested.w * scale,
        h = nested.h * scale;
      items.push({
        kind: "image",
        data,
        name: ["Quantification chart", node.getAttribute("data-protein")]
          .filter(Boolean)
          .join(" · "),
        x: bounds.x + (bounds.w - w) / 2,
        y: bounds.y + (bounds.h - h) / 2,
        w,
        h,
      });
      return;
    }
    if (!data.startsWith("data:image/png;base64,"))
      invalid("embedded original preview");
    let source = sources.get(data);
    if (!source) {
      source = decodePng(
        Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (c) =>
          c.charCodeAt(0),
        ),
      );
      sources.set(data, source);
    }
    if (
      attr(img, "x", 0) !== 0 ||
      attr(img, "y", 0) !== 0 ||
      source.width !== attr(img, "width") ||
      source.height !== attr(img, "height")
    )
      invalid("source geometry");
    const scale = Math.min(bounds.w / nested.w, bounds.h / nested.h),
      w = nested.w * scale,
      h = nested.h * scale;
    const id =
      node.closest("[data-image-id]")?.getAttribute("data-image-id") ?? "";
    items.push({
      kind: "image",
      data: cropBlotPreview(source, nested),
      name: "Blot crop " + id,
      x: bounds.x + (bounds.w - w) / 2,
      y: bounds.y + (bounds.h - h) / 2,
      w,
      h,
    });
  }
  for (const node of root.children) {
    const items: Item[] = [];
    collect(node, items);
    if (items.length)
      blocks.push({
        top: Math.min(...items.map((i) => i.y)),
        bottom: Math.max(...items.map((i) => i.y + i.h)),
        items,
      });
  }
  return {
    blocks,
    box,
    widthInches,
    title:
      root.querySelector(":scope > title")?.textContent ??
      "WispLab Western blot",
  };
}

export async function buildPublicationPptx(svg: string): Promise<Blob> {
  const { blocks, box, widthInches, title } = readFigure(svg);
  const slideWidth = Math.max(1, Math.min(maxInches, widthInches));
  const nativeScale = Math.min(widthInches, slideWidth) / box.w;
  const pages = publicationSlideSections(blocks, box.h, 1 / nativeScale);
  const slideHeight = Math.max(
    1,
    ...pages.map((p) => Math.min(maxInches, (p.bottom - p.top) * nativeScale)),
  );
  const { default: PptxGenJS } = await import("pptxgenjs");
  const deck = new PptxGenJS();
  deck.author = "WispLab";
  deck.title = title;
  deck.defineLayout({ name: "WB", width: slideWidth, height: slideHeight });
  deck.layout = "WB";
  for (const page of pages) {
    const slide = deck.addSlide();
    slide.background = { color: "FFFFFF" };
    const scale = Math.min(nativeScale, slideHeight / (page.bottom - page.top));
    const offset = (slideWidth - box.w * scale) / 2;
    for (const block of page.blocks)
      for (const item of block.items) {
        const pos = {
          x: offset + item.x * scale,
          y: (item.y - page.top) * scale,
          w: item.w * scale,
          h: item.h * scale,
        };
        if (item.kind === "image")
          slide.addImage({
            ...pos,
            data: item.data,
            objectName: item.name,
            altText: item.name,
          });
        else if (item.kind === "rect")
          slide.addShape(deck.ShapeType.rect, {
            ...pos,
            fill: item.fill ? { color: item.fill } : { transparency: 100 },
            line: item.stroke
              ? { color: item.stroke, width: item.strokeWidth * scale * 72 }
              : { transparency: 100 },
          });
        else {
          const fontSize = item.fontSize * scale * 72;
          if (fontSize < 1)
            invalid(
              "one panel exceeds the editable slide size; shorten this crop / 单个面板过高，请缩短裁剪后重试",
            );
          slide.addText(item.text, {
            ...pos,
            fontFace: "Arial",
            fontSize,
            bold: item.bold,
            align: item.align,
            valign: "top",
            color: item.color,
            wrap: false,
            margin: 0,
            paraSpaceAfter: 0,
            paraSpaceBefore: 0,
            lineSpacing: item.spacing * scale * 72,
            objectName: item.name,
          });
        }
      }
  }
  return (await deck.write({ outputType: "blob", compression: true })) as Blob;
}
