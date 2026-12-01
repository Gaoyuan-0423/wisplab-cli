import type { Language } from '../i18n.ts';
import { ifText } from '../i18n/if-experiment.ts';
import type { IfExperiment } from './if-experiment.ts';

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
}

export function ifSampleChart(report: IfExperiment, lang: Language) {
  if (report.diagnostics.some(({ code }) =>
    ['missingIdentity', 'duplicateField', 'duplicateSource', 'missingValue', 'mixedDepth'].includes(code))) return null;
  const groups = report.groups.filter((g) => g.n > 0);
  if (!groups.length) return null;
  const width = Math.max(470, 106 + groups.length * 98);
  const labelLines = groups.map(({ group }) => Array.from(group).reduce((lines, char, i) => {
    const index = Math.floor(i / 11);
    lines[index] = (lines[index] ?? '') + char;
    return lines;
  }, [] as string[]));
  const maxLines = labelLines.reduce((n, lines) => Math.max(n, lines.length), 1);
  const height = 285 + maxLines * 15;
  const left = 79;
  const right = width - 25;
  const top = 43;
  const bottom = 242;
  let min = Infinity;
  let max = -Infinity;
  for (const g of groups) for (const s of g.samples) {
    if (s.value !== null) { min = Math.min(min, s.value); max = Math.max(max, s.value); }
  }
  const padding = (max - min || Math.abs(max) || 1) * 0.12;
  min -= padding;
  max += padding;
  const y = (v: number) => bottom - (v - min) / (max - min) * (bottom - top);
  const label = ifText(report.metric, lang);
  const elements: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial,sans-serif" fill="#1e293b">`,
    '<rect width="100%" height="100%" fill="#fff"/>',
    `<text x="${width / 2}" y="23" text-anchor="middle" font-size="14">${escapeXml(label)}</text>`,
  ];
  for (let i = 0; i <= 4; i++) {
    const tick = min + i / 4 * (max - min);
    const tickLabel = Number(tick.toPrecision(4)).toString();
    elements.push(`<line x1="${left}" x2="${right}" y1="${y(tick)}" y2="${y(tick)}" stroke="#e4e8ec"/>
      <text x="${left - 6}" y="${y(tick) + 4}" text-anchor="end" font-size="11">${tickLabel}</text>`);
  }
  for (const [index, group] of groups.entries()) {
    const x = left + (index + 0.5) * (right - left) / groups.length;
    const samples = group.samples.filter((sample) => sample.value !== null);
    const spread = Math.min(44, (samples.length - 1) * 7);
    for (const [i, sample] of samples.entries()) {
      const offset = samples.length === 1 ? 0 : spread * (i / (samples.length - 1) - 0.5);
      elements.push(`<circle cx="${x + offset}" cy="${y(sample.value!)}" r="4" stroke="#294a79" fill="#7199c7" fill-opacity=".8"><title>${escapeXml(sample.sample)} · ${sample.value}</title></circle>`);
    }
    elements.push(`<line x1="${x - 18}" x2="${x + 18}" y1="${y(group.mean!)}" y2="${y(group.mean!)}" stroke="#172e4b" stroke-width="2"/>`);
    labelLines[index].forEach((line, i) => elements.push(
      `<text x="${x}" y="${bottom + 18 + 15 * i}" text-anchor="middle" font-size="12">${escapeXml(line)}</text>`,
    ));
    const countLabel = report.independentSamples ? `n=${group.n}` : `${ifText('unconfirmedCount', lang)} ${group.n}`;
    elements.push(`<text x="${x}" y="${bottom + 18 + 15 * maxLines}" text-anchor="middle" font-size="11">${countLabel}</text>`);
  }
  elements.push(`<text x="${width / 2}" y="${height - 6}" text-anchor="middle" font-size="10" fill="#435165">${ifText('chartKey', lang)}</text>`, '</svg>');
  return { svg: elements.join(''), width, height, label };
}
