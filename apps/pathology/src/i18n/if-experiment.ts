import type { IfDiagnostic, IfDiagnosticCode, IfMetric } from '../core/if-experiment.ts';
import type { Language } from '../i18n.ts';

const labels = {
  statistics: ['样本统计', 'Sample statistics'],
  formulas: ['逐视野 MFI 为像素强度总和除以像素数。扣背景 MFI 减去矩形并集内的背景均值，扣背景积分减去背景均值乘以视野像素数。每核值为所选积分荧光除以已确认的核数，缺失值留空。', 'Field MFI is the sum of pixel intensities divided by the pixel count. Corrected MFI subtracts the mean over the union of background rectangles. Corrected integrated intensity subtracts that mean times the field pixel count. Per-nucleus values divide raw or corrected integrated intensity by the reviewed nucleus count. Missing values remain blank.'],
  metric: ['分析指标', 'Outcome'],
  fieldId: ['视野编号', 'Field ID'],
  group: ['组别', 'Group'],
  sample: ['样本编号', 'Sample ID'],
  well: ['孔编号', 'Well ID'],
  source: ['原始文件', 'Source file'],
  fields: ['视野', 'Fields'],
  wells: ['孔', 'Wells'],
  samples: ['样本', 'Samples'],
  groups: ['组汇总', 'Groups'],
  comparisons: ['组间比较', 'Comparisons'],
  mean: ['均值', 'Mean'],
  deviation: ['样本标准差', 'Sample SD'],
  count: ['有数值的样本数', 'Samples with value'],
  numberFields: ['视野数', 'Field count'],
  numberWells: ['孔数', 'Well count'],
  point: ['样本均值', 'Sample mean'],
  wellMean: ['孔均值', 'Well mean'],
  chartSvg: ['导出统计图 SVG', 'Export chart SVG'],
  chartPng: ['导出统计图 PNG', 'Export chart PNG'],
  chartPngError: ['无法生成 PNG，可下载矢量 SVG 或重试。', 'PNG export failed. Retry or download the SVG.'],
  otherFormats: ['其他兼容格式', 'Other formats'],
  prismFile: ['导出 Prism 数据项目', 'Export Prism data project'],
  workbook: ['导出 Excel', 'Export Excel'],
  matrix: ['Prism 矩阵', 'Prism matrix'],
  confirm: ['我确认各样本编号代表独立、未配对的实验单位，各组测量同一靶标且采集设置可比。', 'I confirm that sample IDs represent independent, unpaired experimental units, and the groups measure the same target with comparable acquisition settings.'],
  unit: ['同孔视野先取平均，再对同一样本的孔均值等权平均。每个散点代表一个样本，横线表示组均值。', 'Fields are averaged within each well, then well means are averaged within each sample. Each point is one sample. Horizontal lines indicate group means.'],
  tests: ['按样本均值做双侧 Welch t 检验。两组报告原始 p，多组进行全部两两比较并用 Holm 法校正。推断假定实验单位独立、各组样本均值分布近似正态。', 'Two-sided Welch t tests compare sample means. Two groups receive the raw p-value. All pairs in designs with more than two groups receive Holm correction. Inference assumes independent units and approximately normal distributions of sample-level outcomes within groups.'],
  difference: ['均值差（A − B）', 'Mean difference (A − B)'],
  groupA: ['组 A', 'Group A'],
  groupB: ['组 B', 'Group B'],
  adjustedP: ['Holm 校正 p', 'Holm-adjusted p'],
  checks: ['统计状态', 'Analysis status'],
  methods: ['方法', 'Methods'],
  independent: ['独立无配对样本已确认', 'Independent, unpaired samples confirmed'],
  yes: ['是', 'Yes'],
  no: ['否', 'No'],
  ids: ['相关编号', 'Affected IDs'],
  none: ['通过', 'Passed'],
  chartKey: ['散点表示样本均值，横线表示组均值', 'Points show sample means. Lines show group means.'],
  unconfirmedCount: ['样本编号数', 'Sample IDs'],
  chart: ['样本散点图', 'Sample dot plot'],
  rawMean: ['原始平均荧光强度（AU/像素）', 'Raw MFI (AU/pixel)'],
  correctedMean: ['扣背景平均荧光强度（AU/像素）', 'Background-corrected MFI (AU/pixel)'],
  rawIntegrated: ['原始积分荧光（AU）', 'Raw integrated intensity (AU)'],
  correctedIntegrated: ['扣背景积分荧光（AU）', 'Background-corrected integrated intensity (AU)'],
  rawPerNucleus: ['原始积分荧光/核数（AU/核）', 'Raw integrated intensity per nucleus (AU/nucleus)'],
  perNucleus: ['扣背景积分荧光/核数（AU/核）', 'Background-corrected integrated intensity per nucleus (AU/nucleus)'],
} satisfies Record<string | IfMetric, [string, string]>;

export function ifText(key: keyof typeof labels, lang: Language): string {
  return labels[key][lang === 'en' ? 1 : 0];
}

const diagnostics: Record<IfDiagnosticCode, [string, string]> = {
  missingIdentity: ['请补齐视野编号、原始文件、组别、样本编号和孔编号。', 'Complete the field ID, source file, group, sample ID and well ID.'],
  duplicateField: ['视野编号重复，请核对视野归属。', 'Duplicate field ID. Check the field assignment.'],
  duplicateSource: ['同一份原始图像被重复登记。', 'The same source image is registered more than once.'],
  missingValue: ['视野缺少所选指标，所属孔和样本的均值留空。', 'The selected outcome is missing. The corresponding well and sample means are blank.'],
  mixedDepth: ['原始位深不同，仅保留逐视野值。请按可比较的强度标度整理后汇总。', 'Fields have different original bit depths. Only field measurements are available. Use comparable intensity scales before pooling.'],
  sharedSample: ['同一样本编号出现在多个组，需核查配对设计或独立样本的唯一编号。', 'A sample ID occurs in multiple groups. Check for a paired design or assign unique IDs to genuinely distinct samples.'],
  independence: ['仅描述性汇总。确认独立实验单位与可比的采集设置后可做组间检验。', 'Descriptive summaries only. Group tests require confirmation of independent units and comparable acquisition settings.'],
  fewGroups: ['组间检验至少需要两组。', 'Group comparisons require at least two groups.'],
  fewSamples: ['该组有数值的样本少于两个，暂不进行组间检验。', 'This group has fewer than two samples with a value. Group tests are unavailable.'],
  zeroVariance: ['这两个组的组内方差均为零，Welch 检验无法估计。', 'Both groups have zero within-group variance. The Welch test is undefined.'],
};

export function ifDiagnosticText(diagnostic: IfDiagnostic, lang: Language): string {
  return diagnostics[diagnostic.code][lang === 'en' ? 1 : 0];
}

const fieldDetails: Record<string, [string, string]> = {
  sourceChannels: ['原图通道数','Source channels'],
  focusBatch: ['可比成像批次','Comparable acquisition series'],
  focusReview: ['人工清晰度复核','Manual focus review'],
  focusVariance: ['归一化方差（满量程 0–1）','Normalized variance (0–1 native range)'],
  focusSharpness: ['清晰度（邻域差平方均值 / 方差）','Sharpness (mean squared neighbour difference / variance)'],
  focusStatus: ['清晰度提示','Focus status'],
  focusPeerCount: ['可比的其他视野数','Other comparable fields'],
  focusPeerMedian: ['其他视野清晰度中位数','Median sharpness of other fields'],
  targetSha256: ['目标原图 SHA-256', 'Target SHA-256'],
  bitDepth: ['原始位深', 'Original bit depth'],
  targetChannel: ['目标通道（从 0 编号）', 'Target channel (zero-based)'],
  width: ['原图宽度（px）', 'Source width (px)'], height: ['原图高度（px）', 'Source height (px)'],
  pixelCount: ['像素数', 'Pixel count'], backgroundRects: ['背景矩形（原图坐标）', 'Background rectangles (source pixels)'],
  backgroundMean: ['背景均值', 'Background mean'], backgroundPixels: ['背景像素数', 'Background pixel count'],
  saturatedPixels: ['饱和像素数', 'Saturated pixel count'], saturationFraction: ['饱和像素比例', 'Saturated pixel fraction'],
  nucleiCount: ['核数', 'Nucleus count'], nuclearMode: ['核计数模式', 'Nucleus counting mode'],
  nuclearSource: ['核染原图', 'Nuclear source file'], nuclearSha256: ['核染原图 SHA-256', 'Nuclear source SHA-256'],
  nuclearChannel: ['核通道（从 0 编号）', 'Nuclear channel (zero-based)'], nucleusThreshold: ['核阈值', 'Nuclear threshold'],
  nucleusMinAreaPx: ['最小核面积（px）', 'Minimum nucleus area (px)'], candidateCount: ['候选核数', 'Candidate nucleus count'],
  countReviewed: ['已复核核计数', 'Nucleus count reviewed'], micronsPerPixel: ['μm/像素', 'µm/pixel'], measurementError: ['测量状态', 'Measurement status'],
};
export function ifDetailHeader(key: string, lang: Language): string {
  return fieldDetails[key]?.[lang === 'en' ? 1 : 0] ?? key;
}

const focusLabels: Record<string, [string, string]> = {
  'low-information': ['信号或纹理不足，无法判断', 'Insufficient signal or texture'],
  'no-batch': ['待指定可比批次', 'Comparable series unspecified'],
  'few-fields': ['可比视野不足', 'Insufficient comparable fields'],
  'low-relative-score': ['清晰度相对偏低，建议复核', 'Relatively low sharpness: review'],
  'within-comparison': ['未触发低清晰度提示', 'No low-sharpness flag'],
  clear: ['已复核，清晰', 'Reviewed: clear'], suspect: ['已复核，疑似失焦', 'Reviewed: possibly blurred'],
};
export function ifFocusLabel(value: unknown, lang: Language) {
  return focusLabels[String(value)]?.[lang === 'en' ? 1 : 0] ?? '—';
}
