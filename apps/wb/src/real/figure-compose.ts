import type { BackgroundCorrection } from "./model";
import type { LaneRegion, Rect } from "./pixels";

/**
 * Composed publication figure: annotated original + quantification chart +
 * method footer, assembled as one standalone SVG string. Pure string
 * assembly (no DOM), so the layout is unit-testable in Node; rasterization
 * and TIFF encoding stay in figure-export.ts.
 */

export type ComposedFigureLayout = "side-by-side" | "stacked";

export interface ComposedFigureInput {
  layout: ComposedFigureLayout;
  /** Self-contained image href (data URL), never a blob URL. */
  imageHref: string;
  imageWidth: number;
  imageHeight: number;
  regions: LaneRegion[];
  backgroundKind?: BackgroundCorrection["kind"];
  /** Full lane labels; index i labels lane i+1. */
  laneLabels: string[];
  /** Serialized quantification chart `<svg>…</svg>`. */
  chartSvg: string;
  captionLines: string[];
}

const MARGIN = 24;
const GUTTER = 24;
const FOOTER_LINE_HEIGHT = 20;
const TOTAL_WIDTH = 1400;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function chartViewBox(chartSvg: string): { width: number; height: number } {
  const match = /viewBox="([\d.\s+-]+)"/.exec(chartSvg);
  if (match) {
    const parts = match[1].trim().split(/\s+/).map(Number);
    if (
      parts.length === 4 &&
      parts.every(Number.isFinite) &&
      parts[2] > 0 &&
      parts[3] > 0
    )
      return { width: parts[2], height: parts[3] };
  }
  return { width: 900, height: 500 };
}

const LABEL_SIZE = 13;
const LABEL_STEP = 18;

function laneLabelRows(input: ComposedFigureInput, panelWidth: number) {
  const available = panelWidth - 8;
  const scale = panelWidth / input.imageWidth;
  const rows: { right: number; height: number }[] = [];
  const lanes = input.regions
    .map(({ lane, band }) => ({
      lane,
      center: (band.x + band.width / 2) * scale,
      label: input.laneLabels[lane - 1] ?? `Lane ${lane}`,
    }))
    .sort((a, b) => a.center - b.center);
  const labels = lanes.map(({ lane, center, label }) => {
    // A conservative glyph width keeps unmeasured SVG text inside its panel in either language.
    const maxChars = Math.floor(available / LABEL_SIZE);
    const lines = label.split(/\r?\n/).flatMap((part) => {
      const glyphs = Array.from(part);
      const count = Math.max(1, Math.ceil(glyphs.length / maxChars));
      return Array.from({ length: count }, (_, i) =>
        glyphs.slice(i * maxChars, (i + 1) * maxChars).join(""),
      );
    });
    const width =
      Math.max(...lines.map((line) => Array.from(line).length)) * LABEL_SIZE;
    const x = Math.min(
      panelWidth - 4 - width / 2,
      Math.max(4 + width / 2, center),
    );
    let row = rows.findIndex((previous) => previous.right + 6 <= x - width / 2);
    if (row < 0) {
      row = rows.length;
      rows.push({ right: 0, height: 0 });
    }
    rows[row].right = x + width / 2;
    rows[row].height = Math.max(rows[row].height, lines.length * LABEL_STEP);
    return { lane, x, lines, row };
  });
  const offsets: number[] = [];
  let height = 0;
  for (const row of rows) {
    offsets.push(height);
    height += row.height;
  }
  return { labels, offsets, height };
}

function outlinedRegion(rect: Rect, isBackground = false): string {
  const style = isBackground
    ? 'stroke="#6d8baf" stroke-dasharray="4 3"'
    : 'stroke="#148677"';
  return `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="none" ${style} stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
}

export function buildComposedFigureSvg(input: ComposedFigureInput): string {
  if (
    !Number.isFinite(input.imageWidth) ||
    input.imageWidth <= 0 ||
    !Number.isFinite(input.imageHeight) ||
    input.imageHeight <= 0
  )
    throw new Error("Invalid image dimensions / 图像尺寸无效");
  if (!input.imageHref.startsWith("data:image/"))
    throw new Error(
      "The composed figure needs a self-contained image data URL.",
    );
  const chart = input.chartSvg.trim();
  if (!chart.startsWith("<svg"))
    throw new Error("Invalid chart SVG / 图表无效");
  const viewBox = chartViewBox(chart);

  const footerHeight = input.captionLines.length * FOOTER_LINE_HEIGHT;
  const panelWidth =
    input.layout === "side-by-side"
      ? (TOTAL_WIDTH - 3 * MARGIN - GUTTER) / 2
      : TOTAL_WIDTH - 2 * MARGIN;
  const imagePanelHeight = (panelWidth * input.imageHeight) / input.imageWidth;
  const labelRows = laneLabelRows(input, panelWidth);
  const annotatedHeight = imagePanelHeight + labelRows.height;
  const chartPanelHeight = (panelWidth * viewBox.height) / viewBox.width;
  const contentHeight =
    input.layout === "side-by-side"
      ? Math.max(annotatedHeight, chartPanelHeight)
      : annotatedHeight + GUTTER + chartPanelHeight;
  const totalHeight =
    MARGIN + contentHeight + MARGIN + footerHeight + MARGIN / 2;

  const imageX = MARGIN;
  const imageY = MARGIN;
  const chartX =
    input.layout === "side-by-side" ? MARGIN + panelWidth + GUTTER : MARGIN;
  const chartY =
    input.layout === "side-by-side"
      ? MARGIN
      : MARGIN + annotatedHeight + GUTTER;

  // This SVG viewport uses source pixels; the original and both ROI types share precisely one transform.
  const rects = input.regions
    .map(({ lane, band, background }) => {
      const local =
        input.backgroundKind === "rolling-ball"
          ? ""
          : outlinedRegion(background, true);
      return `<g data-lane="${lane}">${outlinedRegion(band)}${local}</g>`;
    })
    .join("");
  // The labels use the outer canvas font size. Reserve rows even for bands on the last source pixel.
  const laneLabels = labelRows.labels
    .map(({ lane, x, lines, row }) => {
      const y = imageY + imagePanelHeight + labelRows.offsets[row] + LABEL_SIZE;
      return `<text data-lane-label="${lane}" x="${imageX + x}" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${LABEL_SIZE}" fill="#222">${lines
        .map(
          (line, i) =>
            `<tspan x="${imageX + x}" dy="${i ? LABEL_STEP : 0}">${escapeXml(line)}</tspan>`,
        )
        .join("")}</text>`;
    })
    .join("");

  const footer = input.captionLines
    .map(
      (line, index) =>
        `<text x="${MARGIN}" y="${(MARGIN + contentHeight + MARGIN / 2 + index * FOOTER_LINE_HEIGHT + 14).toFixed(2)}" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="#444">${escapeXml(line)}</text>`,
    )
    .join("");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${TOTAL_WIDTH}" height="${totalHeight.toFixed(0)}" viewBox="0 0 ${TOTAL_WIDTH} ${totalHeight.toFixed(0)}">`,
    `<rect width="${TOTAL_WIDTH}" height="${totalHeight.toFixed(0)}" fill="#ffffff"/>`,
    `<svg x="${imageX}" y="${imageY}" width="${panelWidth}" height="${imagePanelHeight}" viewBox="0 0 ${input.imageWidth} ${input.imageHeight}" preserveAspectRatio="xMidYMid meet">`,
    `<image href="${escapeXml(input.imageHref)}" x="0" y="0" width="${input.imageWidth}" height="${input.imageHeight}"/>`,
    rects,
    `</svg>`,
    laneLabels,
    `<svg x="${chartX.toFixed(2)}" y="${chartY.toFixed(2)}" width="${panelWidth.toFixed(2)}" height="${chartPanelHeight.toFixed(2)}" viewBox="0 0 ${viewBox.width} ${viewBox.height}" preserveAspectRatio="xMidYMid meet">${chart.replace(/^<svg\b[^>]*>/, "").replace(/<\/svg>\s*$/, "")}</svg>`,
    footer,
    `</svg>`,
  ].join("");
}
