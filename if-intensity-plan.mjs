const name = { type: 'string', minLength: 1 };
const channel = { type: 'integer', enum: [0, 1, 2] };
const nonnegative = { type: 'integer', minimum: 0 };
const positive = { type: 'integer', minimum: 1 };
const rect = { type: 'object', additionalProperties: false, required: ['x', 'y', 'width', 'height'],
  properties: { x: nonnegative, y: nonnegative, width: positive, height: positive } };
export const ifPlanSchema = {
  type: 'object', additionalProperties: false, required: ['fields'],
  properties: {
    metric: { type: 'string', enum: ['rawMean', 'correctedMean', 'rawIntegrated', 'correctedIntegrated', 'rawPerNucleus', 'perNucleus'] },
    independentSamples: { type: 'boolean' },
    fields: { type: 'array', minItems: 1, maxItems: 3000,
      items: { type: 'object', additionalProperties: false, required: ['file', 'fieldId', 'channel'],
        properties: { file: name, fieldId: name, channel, group: name, sample: name, well: name,
          background: { type: 'array', items: rect, maxItems: 1000 },
          manualCount: nonnegative, nuclearChannel: channel, nuclearFile: name, countReviewed: { type: 'boolean' },
          focusBatch: name, focusReview: { type: 'string', enum: ['clear', 'suspect'] },
          minArea: positive, threshold: nonnegative, mpp: { type: 'number', exclusiveMinimum: 0 } } } },
  },
};

export function resolveIfPlan(plan, resolveFile) {
  return { ...plan, fields: plan.fields.map(f => {
    if (f.manualCount !== undefined && (f.nuclearChannel !== undefined || f.nuclearFile !== undefined))
      throw Error('Choose a manual count or a nuclear channel, not both');
    if (f.nuclearFile !== undefined && f.nuclearChannel === undefined) throw Error('nuclearFile requires nuclearChannel');
    if (f.nuclearChannel === undefined && (f.threshold !== undefined || f.minArea !== undefined || f.countReviewed !== undefined))
      throw Error('Segmentation options require a nuclear channel');
    return { ...f, file: resolveFile(f.file), ...(f.nuclearFile ? { nuclearFile: resolveFile(f.nuclearFile) } : {}) };
  }) };
}
