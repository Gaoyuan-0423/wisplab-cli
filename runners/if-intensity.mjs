import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { trackAnalysis } from '../provenance.mjs';
import { CLI_DIR } from '../lib.mjs';

export async function runIfIntensity(plan, cfg) {
  const root = cfg.repos.ihc;
  const loadCore = async name => {
    const url = pathToFileURL(join(root, 'src/core', name + '.ts')).href;
    try {
      return await import(url);
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === url) {
        throw new Error('当前病理引擎缺少原图荧光强度模块，请使用随附引擎 / Configured pathology engine lacks raw IF intensity support. Use the bundled pathology engine.');
      }
      throw error;
    }
  };
  const paths = [...new Set(plan.fields.flatMap(f => f.nuclearFile ? [f.file, f.nuclearFile] : [f.file]))];
  const { independentSamples = false, metric = 'rawMean' } = plan;
  return trackAnalysis({ analysis: 'if-intensity', engineDir: root, bridgeDir: CLI_DIR, parameters: plan,
    inputs: paths.map(path => ({ path })) }, async () => {
    const [{ decodeIntensityImage }, { newIfField, measureIfField }, { analyzeIfExperiment }] = await Promise.all([
      loadCore('if-intensity'), loadCore('if-workflow'), loadCore('if-experiment'),
    ]);
    async function readSource(path) {
      if ((await stat(path)).size > 256 * 1024 * 1024) throw Error('原图超过 256 MiB / Source file exceeds 256 MiB');
      const bytes = await readFile(path);
      return { name: basename(path), sha256: createHash('sha256').update(bytes).digest('hex'), image: decodeIntensityImage(bytes) };
    }
    const rows = [];
    for (const f of plan.fields) {
      try {
        const target = await readSource(f.file);
        const paired = f.nuclearFile ? f.nuclearFile === f.file ? target : await readSource(f.nuclearFile) : undefined;
        const field = { ...newIfField(f.file, f.fieldId, f.channel, f.fieldId), ...f,
          nuclearMode: f.manualCount !== undefined ? 'manual' : f.nuclearFile ? 'file' : f.nuclearChannel !== undefined ? 'channel' : 'none' };
        rows.push(measureIfField(field, target, paired).row);
      } catch (error) { throw Error(f.fieldId + ' (' + f.file + '): ' + error.message); }
    }
    return analyzeIfExperiment(rows, metric, independentSamples);
  });
}
