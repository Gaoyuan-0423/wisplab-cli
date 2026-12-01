import {
  descriptiveStatistics,
  results,
  realPairedTests,
  type RealProject,
  type RealResult,
  type RealStatistics,
} from "./model";
import {
  selectedChartProteins,
  type PublicationSettings,
} from "./publication-settings";

export function publicationChartData(
  project: RealProject,
  settings: PublicationSettings,
  allRows?: RealResult[],
  allSummaries?: RealStatistics[],
  effects?: ReturnType<typeof realPairedTests>,
) {
  const protein = settings.chartProtein;
  if (!protein) return undefined;
  const summaries =
    allSummaries?.filter((group) => group.protein === protein) ??
    descriptiveStatistics(project, protein);
  const included = (allRows ?? results(project)).filter(
    (row) =>
      row.protein === protein &&
      row.status !== "blocked" &&
      row.fold !== null &&
      Number.isFinite(row.fold) &&
      summaries.some(
        (group) =>
          group.sample === row.sample &&
          group.replicates.includes(row.unitId ?? row.replicate),
      ),
  );
  const represented = settings.rows.filter((row) =>
    project.images.some(
      (image) =>
        image.id === row.imageId &&
        image.role === "target" &&
        image.protein === protein,
    ),
  );
  const containsMeasuredBand = (
    row: (typeof represented)[number],
    result: RealResult,
  ) => {
    if (result.imageId !== row.imageId) return false;
    const image = project.images.find((item) => item.id === row.imageId);
    const band = image?.regions.find(
      (region) => region.lane === result.lane,
    )?.band;
    if (!band || image?.excluded) return false;
    const cx = band.x + band.width / 2,
      cy = band.y + band.height / 2;
    return (
      cx >= row.crop.x &&
      cx < row.crop.x + row.crop.width &&
      cy >= row.crop.y &&
      cy < row.crop.y + row.crop.height
    );
  };
  const matched = represented.filter((row) =>
    included.some((result) => containsMeasuredBand(row, result)),
  );
  return {
    protein,
    style: settings.chartStyle ?? "bars",
    summaries,
    ...(effects && {
      pairedEffect:
        effects.find((entry) => entry.protein === protein)?.result ?? null,
    }),
    representativeRowIds: matched.map((row) => row.id),
    compatible: !!represented.length && matched.length === represented.length,
    plotted: included.map((row) => ({
      imageId: row.imageId,
      imageRevision: row.analysisRevision,
      referenceId: row.referenceImageId,
      referenceRevision: row.referenceRevision,
      lane: row.lane,
      condition: row.sample,
      independentUnit: row.unitId ?? row.replicate,
      fold: row.fold,
      ratio: row.ratio,
    })),
  };
}

export function selectedChartData(
  project: RealProject,
  settings: PublicationSettings,
  includeEffect = false,
) {
  const proteins = selectedChartProteins(settings);
  if (!proteins.length) return [];
  const rows = results(project),
    summaries = descriptiveStatistics(project);
  const effects =
    includeEffect && settings.chartStyle === "effect"
      ? realPairedTests(project)
      : undefined;
  return proteins.map((chartProtein) =>
    publicationChartData(
      project,
      { ...settings, chartProtein },
      rows,
      summaries,
      effects,
    )!,
  );
}

export function eligiblePublicationChartProteins(
  project: RealProject,
  settings: PublicationSettings,
  rows: RealResult[],
  summaries: RealStatistics[],
): string[] {
  const imageIds = new Set(settings.rows.map((row) => row.imageId));
  const proteins = new Set(
    project.images
      .filter((image) => imageIds.has(image.id) && image.role === "target")
      .map((image) => image.protein),
  );
  return [...proteins].filter(
    (chartProtein) =>
      publicationChartData(
        project,
        { ...settings, chartProtein },
        rows,
        summaries,
      )?.compatible,
  );
}

function unescapeXml(attribute: string) {
  return attribute.replace(
    /&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,
    (entity, value: string) => {
      if (value.startsWith("#")) {
        const code =
          value[1]?.toLowerCase() === "x"
            ? parseInt(value.slice(2), 16)
            : Number(value.slice(1));
        return code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : entity;
      }
      return (
        (
          { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<
            string,
            string
          >
        )[value] ?? entity
      );
    },
  );
}

export function readPublicationChart(
  project: RealProject,
  settings: PublicationSettings,
  language: "zh" | "en",
  svg: string | undefined,
  data: NonNullable<ReturnType<typeof publicationChartData>>,
) {
  if (!data.compatible)
    throw new Error(
      "所选统计蛋白须与图版中参与统计的目标条带对应 / The selected protein must match target bands included in the plotted statistics.",
    );
  const input = svg?.trim();
  const root = input?.match(
    /^<svg\b((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*>/,
  );
  if (!input || !root || !input.endsWith("</svg>"))
    throw new Error(
      "缺少当前统计图 / The current statistics chart is missing.",
    );
  const attrs = new Map(
    Array.from(
      root[1].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
      (m) => [m[1], unescapeXml(m[2] ?? m[3])],
    ),
  );
  const expected = {
    project: project.id,
    revision: project.updatedAt,
    protein: settings.chartProtein,
    style: data.style,
    language,
    presentation: settings.presentation ?? "review",
  };
  if (
    Object.entries(expected).some(
      ([key, value]) => attrs.get("data-wb-" + key) !== value,
    )
  ) {
    throw new Error(
      "统计图对应的蛋白、项目版本或显示设置已变化，请刷新预览 / The chart does not match the current protein, project revision, or display settings.",
    );
  }
  const box = attrs.get("viewBox")?.trim().split(/\s+/).map(Number);
  if (
    !box ||
    box.length !== 4 ||
    !box.every(Number.isFinite) ||
    box[0] !== 0 ||
    box[1] !== 0 ||
    box[2] <= 0 ||
    box[3] <= 0
  )
    throw new Error("统计图尺寸无效 / Invalid chart dimensions.");
  const encoded = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < encoded.length; i += 32768)
    binary += String.fromCharCode(...encoded.subarray(i, i + 32768));
  // Keep the workbench's original vector marks inside an isolated image resource.
  return {
    width: box[2],
    height: box[3],
    data: "data:image/svg+xml;base64," + btoa(binary),
    anchor: data.representativeRowIds[0],
    protein: data.protein,
  };
}
