import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMcpHandler } from '../../mcp-server.mjs';
import { loadConfig } from '../../lib.mjs';
import { assertVerifiedEngine } from './verified-engine.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

// Four stored unsigned 16-bit samples in a single uncompressed little-endian TIFF strip.
function targetTiff(pixels) {
  const tags = [[256,4,2],[257,4,2],[258,3,16],[259,3,1],[262,3,1],[273,4,122],[277,3,1],[278,4,2],[279,4,8]];
  const bytes = Buffer.alloc(130);
  bytes.write('II'); bytes.writeUInt16LE(42, 2); bytes.writeUInt32LE(8, 4); bytes.writeUInt16LE(tags.length, 8);
  tags.forEach(([tag, type, value], i) => {
    const at = 10 + i * 12;
    bytes.writeUInt16LE(tag, at); bytes.writeUInt16LE(type, at + 2); bytes.writeUInt32LE(1, at + 4);
    bytes.writeUInt32LE(value, at + 8);
  });
  pixels.forEach((v, i) => bytes.writeUInt16LE(v, 122 + 2 * i));
  return bytes;
}
test('the IF command and MCP tool measure native pixels and reproduce one independent sample', async t => {
  const dir = mkdtempSync(join(tmpdir(),'wisplab-if-raw-'));
  t.after(() => rmSync(dir, { recursive:true, force:true }));
  const configPath = join(dir,'config.json');
  const enginePath = loadConfig().repos.ihc;
  const engine = assertVerifiedEngine('ihc', enginePath);
  writeFileSync(configPath, JSON.stringify({ repos: { ihc: enginePath }, allowPaths: [dir] }));
  const pixels = [1000, 4000, 10000, 65000];
  const path = join(dir, 'raw.tif');
  writeFileSync(path, targetTiff(pixels));
  const field = { file:'raw.tif', fieldId:'f01', group:'A', sample:'001', well:'01', channel:0, manualCount:2,
    background:[{ x:0, y:0, width:1, height:1 }] };
  const plan = { fields:[{ ...field, focusBatch:'same acquisition', focusReview:'suspect' }], metric:'perNucleus' };
  writeFileSync(join(dir,'plan.json'), JSON.stringify(plan));
  const cli = spawnSync(process.execPath, [join(root,'cli.mjs'),'if-intensity',join(dir,'plan.json'),'--config',configPath], { encoding:'utf8' });
  const handle = createMcpHandler({ cfg:loadConfig(configPath) });
  const reply = await handle({ jsonrpc:'2.0', id:1, method:'tools/call', params:{ name:'if_quantify',
    arguments:{ plan:{ ...plan, fields:[{ ...plan.fields[0], file:path }] } },
    _meta:{ 'io.modelcontextprotocol/protocolVersion':'2026-07-28', 'io.modelcontextprotocol/clientCapabilities':{} } } });
  // The separately locked historical checkout predates this feature.
  if (!engine.modulePath && !existsSync(join(enginePath, 'src/core/if-intensity.ts'))) {
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /lacks raw IF intensity support/);
    assert.equal(reply.result.isError, true);
    assert.match(reply.result.content[0].text, /lacks raw IF intensity support/);
    return;
  }
  assert.equal(cli.status,0,cli.stderr);
  const result = JSON.parse(cli.stdout);
  assert.equal(result.fields[0].values.rawIntegrated,80000);
  assert.equal(result.samples[0].value,38000);
  assert.equal(result.fields[0].details.focusStatus,'low-information');
  assert.equal(result.fields[0].details.focusBatch,'same acquisition');
  assert.equal(result.fields[0].details.focusReview,'suspect');
  assert.equal(result.provenance.status,'success');
  assert.equal(reply.result.isError,false,reply.result.content[0].text);
  assert.deepEqual(JSON.parse(reply.result.content[0].text).fields, result.fields);
  assert.deepEqual(readFileSync(path),targetTiff(pixels));
});
