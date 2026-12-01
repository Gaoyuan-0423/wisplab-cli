import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, realpathSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createMcpHandler, SUPPORTED_VERSIONS } from '../mcp-server.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const meta = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
};
const request = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: meta } });
const call = (name, args) => request('tools/call', { name, arguments: args });
const initialize = (protocolVersion = '2025-11-25') => ({
  jsonrpc: '2.0', id: 1, method: 'initialize',
  params: { protocolVersion, capabilities: {}, clientInfo: { name: 'test', version: '1' } },
});
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'wisplab-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const allowed = join(dir, 'allowed');
  const outside = join(dir, 'allowed-sibling');
  mkdirSync(allowed); mkdirSync(outside);
  const image = join(allowed, 'sample.png');
  const other = join(outside, 'outside.png');
  writeFileSync(image, 'synthetic test fixture'); writeFileSync(other, 'outside');
  const calls = [];
  const engine = {
    runWb: (a) => { calls.push(a); return { files: a.files }; },
    runPcr: (a) => { calls.push(a); return { files: a.files }; },
    previewPcr: (a) => { calls.push(a); return { files: a.files }; },
    runIhc: async (a) => { await new Promise((r) => setTimeout(r, 15)); calls.push(a); return { coloc: a.coloc, value: 42 }; },
    runVerifyPcr: (dir) => { calls.push(dir); return { exitCode: 0, output: 'verified' }; },
  };
  return { dir, allowed, outside, image, other, calls, engine, cfg: { allowPaths: [allowed] } };
}

test('modern discovery advertises explicit versions and modern results', async (t) => {
  const f = fixture(t); const handle = createMcpHandler(f);
  const result = (await handle(request('server/discover'))).result;
  assert.deepEqual(result.supportedVersions, SUPPORTED_VERSIONS);
  assert.equal(result.resultType, 'complete');
  assert.equal(result._meta['io.modelcontextprotocol/serverInfo'].version, JSON.parse(readFileSync(join(root, 'package.json'))).version);
  assert.equal((await handle(request('tools/list'))).result.tools.length, 6);
});

test('legacy negotiation never echoes an unsupported or modern version', async (t) => {
  const handle = createMcpHandler(fixture(t));
  for (const version of ['2026-07-28', '2099-01-01']) {
    assert.equal((await handle(initialize(version))).result.protocolVersion, '2025-11-25');
  }
  assert.equal((await handle(initialize('2024-11-05'))).result.protocolVersion, '2024-11-05');
  const listed = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(listed.result.tools.length, 6);
  assert.equal(listed.result.resultType, undefined);
});

test('modern requests validate metadata independently of previous requests', async (t) => {
  const handle = createMcpHandler(fixture(t));
  assert.equal((await handle(request('ping'))).result.resultType, 'complete');
  assert.equal((await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).error.code, -32600);
  const wrong = request('tools/list');
  wrong.params._meta = { ...meta, 'io.modelcontextprotocol/protocolVersion': '2099-01-01' };
  assert.equal((await handle(wrong)).error.code, -32022);
  const missing = request('tools/list');
  missing.params._meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' };
  assert.equal((await handle(missing)).error.code, -32602);
});

test('IHC and IF await asynchronous results instead of serializing a Promise', async (t) => {
  const f = fixture(t); const handle = createMcpHandler(f);
  for (const name of ['ihc_quantify', 'if_colocalize']) {
    const response = await handle(call(name, { files: [f.image] }));
    assert.equal(response.result.isError, false);
    assert.deepEqual(JSON.parse(response.result.content[0].text), { coloc: name === 'if_colocalize', value: 42 });
  }
  assert.equal(f.calls.length, 2);
});

test('asynchronous failures become tool errors and the handler remains usable', async (t) => {
  const f = fixture(t);
  f.engine.runIhc = async () => { await Promise.resolve(); throw new Error('browser launch failed'); };
  const handle = createMcpHandler(f);
  const response = await handle(call('ihc_quantify', { files: [f.image] }));
  assert.equal(response.result.isError, true);
  assert.match(response.result.content[0].text, /browser launch failed/);
  assert.equal((await handle(request('ping'))).result.resultType, 'complete');
});

test('input arrays, numeric options, enum values and unknown flags are validated before execution', async (t) => {
  const f = fixture(t); const handle = createMcpHandler(f);
  for (const args of [{}, { files: [] }, { files: 'wrong' }, { files: [2] },
    { files: [f.image], lanes: 0 }, { files: [f.image], lanes: 2.5 },
    { files: [f.image], bg: 'typo' }, { files: [f.image], unknown: true }]) {
    assert.equal((await handle(call('wb_quantify', args))).result.isError, true);
  }
  assert.equal((await handle(call('pcr_analyze', { files: [f.image], efficiencies: { gene: '92' } }))).result.isError, true);
  assert.equal(f.calls.length, 0);
});

test('allowPaths rejects traversal, sibling prefixes and escaping symlinks', async (t) => {
  const f = fixture(t); const handle = createMcpHandler(f);
  const link = join(f.allowed, 'escape.png'); symlinkSync(f.other, link);
  for (const path of [f.other, join(f.allowed, '..', 'allowed-sibling', 'outside.png'), link]) {
    const response = await handle(call('wb_quantify', { files: [path] }));
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /outside allowPaths/);
  }
  assert.equal(f.calls.length, 0);
});

test('controlTif is checked with the same policy as primary images', async (t) => {
  const f = fixture(t); const handle = createMcpHandler(f);
  const response = await handle(call('ihc_quantify', { files: [f.image], controlTif: f.other }));
  assert.equal(response.result.isError, true);
  assert.match(response.result.content[0].text, /outside allowPaths/);
  assert.equal(f.calls.length, 0);
});

test('tilde roots expand and allowed symlinks are passed as canonical paths', async (t) => {
  const f = fixture(t);
  const homeDir = mkdtempSync(join(tmpdir(), 'wisplab-tilde-'));
  t.after(() => rmSync(homeDir, { recursive: true, force: true }));
  const image = join(homeDir, 'image.png'); writeFileSync(image, 'fixture');
  const link = join(homeDir, 'link.png'); symlinkSync(image, link);
  f.cfg.allowPaths = ['~/' + relative(homedir(), homeDir)];
  const response = await createMcpHandler(f)(call('wb_quantify', { files: [link] }));
  assert.equal(response.result.isError, false);
  assert.deepEqual(f.calls[0].files, [realpathSync(image)]);
});

test('pcr_verify is not exposed over MCP unless verify.allowMcp is configured', async (t) => {
  const f = fixture(t);
  // Even with scripts planted inside allowPaths, the default server must not run them.
  writeFileSync(join(f.allowed, 'dump_app.ts'), ''); writeFileSync(join(f.allowed, 'reference_check.py'), '');
  const handle = createMcpHandler(f);
  const names = (await handle(request('tools/list'))).result.tools.map((tool) => tool.name);
  assert.equal(names.includes('pcr_verify'), false);
  for (const args of [{}, { dir: f.allowed }]) {
    assert.equal((await handle(call('pcr_verify', args))).error.code, -32602);
  }
  f.cfg.verify = { allowMcp: false, dir: f.allowed };
  assert.equal((await createMcpHandler(f)(call('pcr_verify', {}))).error.code, -32602);
  assert.equal(f.calls.length, 0);
});

test('enabled pcr_verify runs only the configured directory and rejects a model-supplied dir', async (t) => {
  const f = fixture(t);
  const verifyDir = join(f.dir, 'verify'); mkdirSync(verifyDir);
  writeFileSync(join(verifyDir, 'dump_app.ts'), ''); writeFileSync(join(verifyDir, 'reference_check.py'), '');
  writeFileSync(join(f.allowed, 'dump_app.ts'), ''); writeFileSync(join(f.allowed, 'reference_check.py'), '');
  f.cfg.verify = { allowMcp: true, dir: verifyDir };
  const handle = createMcpHandler(f);
  const listed = (await handle(request('tools/list'))).result.tools.find((tool) => tool.name === 'pcr_verify');
  assert.equal(Object.hasOwn(listed.inputSchema.properties, 'dir'), false);
  const injected = await handle(call('pcr_verify', { dir: f.allowed }));
  assert.equal(injected.result.isError, true);
  assert.match(injected.result.content[0].text, /unknown argument/);
  assert.equal(f.calls.length, 0);
  const response = await handle(call('pcr_verify', {}));
  assert.equal(response.result.isError, false);
  assert.deepEqual(f.calls, [realpathSync(verifyDir)]);
});

test('enabled pcr_verify rejects scripts that resolve outside the configured directory', async (t) => {
  const f = fixture(t);
  const verifyDir = join(f.dir, 'verify'); mkdirSync(verifyDir);
  writeFileSync(join(verifyDir, 'dump_app.ts'), '');
  symlinkSync(f.other, join(verifyDir, 'reference_check.py'));
  f.cfg.verify = { allowMcp: true, dir: verifyDir };
  const response = await createMcpHandler(f)(call('pcr_verify', {}));
  assert.equal(response.result.isError, true);
  assert.match(response.result.content[0].text, /outside allowPaths/);
  f.cfg.verify = { allowMcp: true, dir: join(f.dir, 'missing') };
  assert.equal((await createMcpHandler(f)(call('pcr_verify', {}))).result.isError, true);
  assert.equal(f.calls.length, 0);
  assert.throws(() => createMcpHandler({ ...f, cfg: { ...f.cfg, verify: { allowMcp: 'yes' } } }), /allowMcp/);
});

test('failed verification sets isError even when the subprocess returns a result', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.allowed, 'dump_app.ts'), ''); writeFileSync(join(f.allowed, 'reference_check.py'), '');
  f.cfg.verify = { allowMcp: true, dir: f.allowed };
  f.engine.runVerifyPcr = () => ({ exitCode: 1, output: 'verification failed' });
  const response = await createMcpHandler(f)(call('pcr_verify', {}));
  assert.equal(response.result.isError, true);
  assert.equal(JSON.parse(response.result.content[0].text).exitCode, 1);
});

test('partial and complete batch failures preserve results and set isError', async (t) => {
  const f = fixture(t);
  for (const entries of [[{ file: 'bad.csv', error: 'invalid table' }],
    [{ file: 'ok.csv', results: [] }, { file: 'bad.csv', error: 'invalid table' }]]) {
    f.engine.runPcr = () => ({ files: entries });
    const response = await createMcpHandler(f)(call('pcr_analyze', { files: [f.image] }));
    assert.equal(response.result.isError, true);
    assert.deepEqual(JSON.parse(response.result.content[0].text), { files: entries });
  }
  f.engine.runWb = () => ({ images: [{ file: 'bad.png', error: 'invalid pixels' }] });
  assert.equal((await createMcpHandler(f)(call('wb_quantify', { files: [f.image] }))).result.isError, true);
});

test('malformed JSON and unknown tools return protocol errors; notifications have no response', async (t) => {
  const handle = createMcpHandler(fixture(t));
  assert.equal((await handle('{')).error.code, -32700);
  assert.equal((await handle([])).error.code, -32600);
  assert.equal((await handle(call('not-a-tool', {}))).error.code, -32602);
  assert.equal((await handle(call('pcr_verify', null))).error.code, -32602);
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('stdio --config reaches the shared engine dispatcher instead of environment fallback', (t) => {
  const f = fixture(t);
  const repo = join(f.dir, 'mock-wb'); const bin = join(repo, 'node_modules', '.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'tsx'), '#!/usr/bin/env node\nconsole.log(\'@@WISPLAB@@{"configuredEngine":true}\');\n', { mode: 0o755 });
  const configPath = join(f.dir, 'explicit.json');
  writeFileSync(configPath, JSON.stringify({ repos: { wb: repo }, allowPaths: [f.allowed] }));
  const result = spawnSync(process.execPath, [join(root, 'mcp-server.mjs'), '--config', configPath], {
    cwd: f.dir, encoding: 'utf8', env: { ...process.env, WISPLAB_CONFIG: join(f.dir, 'wrong.json') },
    input: JSON.stringify(call('wb_quantify', { files: [f.image] })) + '\n', timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.equal(response.result.isError, false, response.result.content[0].text);
  const resultData = JSON.parse(response.result.content[0].text);
  assert.equal(resultData.configuredEngine, true);
  assert.equal(resultData.provenance.analysis, "wb");
  assert.equal(resultData.provenance.inputs[0].before.sha256.length, 64);
});

test('stdio drains asynchronous calls at EOF and processes both requests in order', (t) => {
  const f = fixture(t);
  copyFileSync(join(root, 'mcp-server.mjs'), join(f.dir, 'mcp-server.mjs'));
  copyFileSync(join(root, 'runtime-controls.mjs'), join(f.dir, 'runtime-controls.mjs'));
  copyFileSync(join(root, 'image-review.mjs'), join(f.dir, 'image-review.mjs'));
  for (const name of ['pcr-groups.mjs','schema-validation.mjs', 'if-intensity-plan.mjs', 'pcr-inference.mjs','pcr-import.mjs', 'pcr-options.mjs']) copyFileSync(join(root,name),join(f.dir,name));
  writeFileSync(join(f.dir, 'package.json'), JSON.stringify({ version: 'test', type: 'module' }));
  writeFileSync(join(f.dir, 'lib.mjs'), `export function config() { return ${JSON.stringify(f.cfg)}; }
    export async function runIhc({ coloc }) {
      await new Promise(resolve => setTimeout(resolve, 30));
      return { completed: true, coloc };
    }
  `);
  const first = call('ihc_quantify', { files: [f.image] });
  const second = { ...call('if_colocalize', { files: [f.image] }), id: 2 };
  const result = spawnSync(process.execPath, [join(f.dir, 'mcp-server.mjs')], {
    cwd: f.dir, encoding: 'utf8', input: [first, second].map(JSON.stringify).join('\n') + '\n', timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  const responses = result.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(responses.map((r) => r.id), [1, 2]);
  assert.deepEqual(responses.map((r) => JSON.parse(r.result.content[0].text)), [
    { completed: true, coloc: false }, { completed: true, coloc: true },
  ]);
});

test('MCP forwards QC options and rejects unknown QC keys', async (t) => {
  const f=fixture(t);const handler=createMcpHandler(f);
  const args={files:[f.image],qc:{maxCq:35,repSD:0.5},qcMode:'exclude',excludeRows:[2]};
  assert.equal((await handler(call('pcr_analyze',args))).result.isError,false);
  assert.deepEqual(f.calls[0].qc,args.qc);assert.equal(f.calls[0].qcMode,'exclude');assert.deepEqual(f.calls[0].excludeRows,[2]);
  assert.equal((await handler(call('pcr_analyze',{files:[f.image],qc:{typo:3}}))).result.isError,true);
});

test('MCP forwards explicit biological design and supports a single reference',async t=>{
 const f=fixture(t),handle=createMcpHandler(f);
 const design={samples:{C1:'C',S1:'S'},controlGroup:'C'};
 const reply=await handle(call('pcr_analyze',{files:[f.image],refGenes:['GAPDH'],biologicalDesign:design}));
 assert.equal(reply.result.isError,false);assert.deepEqual(f.calls[0].refGenes,['GAPDH']);
 assert.deepEqual(f.calls[0].biologicalDesign,design);
 const bad=await handle(call('pcr_analyze',{files:[f.image],biologicalDesign:{...design,paired:true}}));
 assert.ok(bad.error || bad.result.isError);
});

test('MCP preview exposes exact import mapping without reference requirements and validates selectors',async t=>{
 const f=fixture(t),handle=createMcpHandler(f);
 const importOptions={sheet:'2',headerRow:3,columns:{sample:'Specimen',target:2,cq:3}};
 const result=await handle(call('pcr_preview',{files:[f.image],importOptions,runtime:{timeoutMs:6000}}));
 assert.equal(result.result.isError,false);assert.deepEqual(f.calls[0].importOptions,importOptions);
 assert.equal(f.calls[0].refGenes,undefined);assert.equal(f.calls[0].runtime.timeoutMs,6000);
 for(const options of [{sheet:2},{headerRow:0},{columns:{sample:1,target:2}},{columns:{sample:1,target:2,cq:0}},
   {columns:{sample:1,target:2,cq:1.5}},{columns:{sample:1,target:2,cq:''}},{columns:{sample:1,target:2,cq:{index:3}}}]) {
   assert.equal((await handle(call('pcr_preview',{files:[f.image],importOptions:options}))).result.isError,true);
 }
 assert.equal((await handle(call('pcr_preview',{files:[f.image],refGenes:['R']}))).result.isError,true);
 assert.equal(f.calls.length,1);
});

test('MCP paired biological design and import options reach analysis and invalid pairing never starts',async t=>{
 const f=fixture(t),handle=createMcpHandler(f);
 const biologicalDesign={samples:{C1:'C',C2:'C',S1:'S',S2:'S'},controlGroup:'C',paired:true,pairIds:{C1:'P1',S1:'P1',C2:'P2',S2:'P2'}};
 const importOptions={sheet:'Results',columns:{sample:1,target:2,cq:3}};
 const result=await handle(call('pcr_analyze',{files:[f.image],refGenes:['GAPDH'],biologicalDesign,importOptions}));
 assert.equal(result.result.isError,false);assert.deepEqual(f.calls[0].biologicalDesign,biologicalDesign);
 assert.deepEqual(f.calls[0].importOptions,importOptions);
 for(const design of [{...biologicalDesign,pairIds:{C1:'P1',S1:'P1'}},{...biologicalDesign,paired:false},
   {...biologicalDesign,pairIds:{...biologicalDesign.pairIds,S2:'P3'}}]) {
   assert.equal((await handle(call('pcr_analyze',{files:[f.image],biologicalDesign:design}))).result.isError,true);
 }
 assert.equal(f.calls.length,1);
});

test('legacy progress uses only requested tokens; queued cancellation never starts the job', async t => {
  const f = fixture(t), notifications = [], started = [];
  let complete;
  f.engine.runIhc = async ({ runtime, files }) => {
    started.push(files[0]);
    runtime.onProgress({ progress: 0, total: 1, message: 'started' });
    await new Promise(resolve => { complete = resolve; });
    runtime.onProgress({ progress: 1, total: 1, message: 'done' });
    return { files: [{ file: files[0] }] };
  };
  const handle = createMcpHandler({ ...f, notify: event => notifications.push(event) });
  await handle(initialize());
  const a = handle({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'ihc_quantify', arguments: { files: [f.image] }, _meta: { progressToken: 99 } } });
  await new Promise(resolve => setImmediate(resolve));
  const b = handle({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'ihc_quantify', arguments: { files: [f.image] } } });
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 11 } }), null);
  complete();
  assert.equal((await a).result.isError, false); assert.equal(await b, null);
  assert.equal(started.length, 1);
  assert.deepEqual(notifications.map(n => [n.params.progressToken, n.params.progress]), [[99, 0], [99, 1]]);
});

test('MCP combines IHC/IF review options with runtime deadlines and cancellation signals', async t => {
  const f = fixture(t), handle = createMcpHandler(f);
  const runtime = { timeoutMs: 9000, fileTimeoutMs: 3000 };
  const roiManifest = { schemaVersion: 'wisplab.rois/v1', images: [{ file: 'sample.png', sha256: 'a'.repeat(64), coordinateSpace: 'source', sourceWidth: 20, sourceHeight: 20,
    rois: [{ id: 'r1', name: 'Region', x: 1, y: 1, w: 10, h: 10 }] }] };
  const ihc = await handle(call('ihc_quantify', { files: [f.image], runtime, roiManifest, mpp: 0.5, includeNuclei: true, reviewDir: f.allowed }));
  assert.equal(ihc.result.isError, false);
  assert.deepEqual(f.calls[0].roiManifest, roiManifest); assert.equal(f.calls[0].mpp, 0.5); assert.equal(f.calls[0].includeNuclei, true);
  assert.equal(f.calls[0].reviewDir, realpathSync(f.allowed));
  assert.equal(f.calls[0].runtime.timeoutMs, 9000); assert.equal(f.calls[0].runtime.fileTimeoutMs, 3000);
  assert.equal(f.calls[0].runtime.signal instanceof AbortSignal, true);
  const result = await handle(call('if_colocalize', { files: [f.image], runtime, channels: ['B', 'G'], reviewDir: f.allowed }));
  assert.equal(result.result.isError, false); assert.deepEqual(f.calls[1].channels, ['B', 'G']); assert.equal(f.calls[1].runtime.timeoutMs, 9000);
  assert.equal((await handle(call('if_colocalize', { files: [f.image], channels: ['R', 'G', 'B'] }))).result.isError, true);
});

test('MCP review outputs obey allowPaths including symlink targets', async t => {
  const f = fixture(t), handle = createMcpHandler(f);
  const escape = join(f.allowed, 'output-link'); symlinkSync(f.outside, escape);
  for (const reviewDir of [f.outside, escape]) {
    const response = await handle(call('ihc_quantify', { files: [f.image], reviewDir }));
    assert.equal(response.result.isError, true); assert.match(response.result.content[0].text, /outside allowPaths/);
  }
  assert.equal(f.calls.length, 0);
});

test('MCP retains image results while marking review or runtime job errors', async t => {
  const f = fixture(t), handle = createMcpHandler(f);
  for (const failure of [{ review: { error: 'review disk full' } }, { error: 'cleanup timeout' }]) {
    f.engine.runIhc = async () => ({ files: [{ file: 'sample.png', value: 42 }], ...failure });
    const response = await handle(call('ihc_quantify', { files: [f.image] }));
    assert.equal(response.result.isError, true);
    assert.equal(JSON.parse(response.result.content[0].text).files[0].value, 42);
  }
});

test('MCP preserves explicit experimental-unit assignments and rejects malformed confirmation', async t => {
  const f = fixture(t); const handler = createMcpHandler(f);
  const design = { kind: 'independent', confirmed: true, controlGroup: 'C', assignments: [{ plate: 'P', sample: 'C1', unitId: 'U1', group: 'C' }] };
  const result = await handler(call('pcr_analyze', { files: [f.image], experimentalDesign: design }));
  assert.equal(result.result.isError, false);
  assert.deepEqual(f.calls[0].experimentalDesign, design);
  for (const invalid of [{ ...design, confirmed: 'true' }, { ...design, extra: 1 }, { ...design, assignments: [{ sample: 'C1', unitId: 'U1', group: 'C' }] }]) {
    assert.equal((await handler(call('pcr_analyze', { files: [f.image], experimentalDesign: invalid }))).result.isError, true);
  }
  assert.equal((await handler(call('pcr_analyze', { files: [f.image], experimentalDesign: design, biologicalDesign: { samples: {C1:'C',T1:'T'}, controlGroup:'C' } }))).result.isError,true);
  assert.equal(f.calls.length, 1);
});

test('raw IF quantification validates both target and nuclear paths and explicit count sources', async t => {
  const f = fixture(t);
  f.engine.runIfIntensity = ({ plan }) => ({ plan });
  const handle = createMcpHandler(f);
  const field = { file: f.image, fieldId: 'F01', channel: 0, nuclearFile: f.image, nuclearChannel: 2 };
  const submit = entry => handle(call('if_quantify', { plan: { fields: [entry] } }));
  const good = await submit(field);
  assert.equal(good.result.isError, false);
  assert.equal(JSON.parse(good.result.content[0].text).plan.fields[0].nuclearFile, realpathSync(f.image));
  for (const invalid of [{ ...field, nuclearFile: f.other }, { ...field, manualCount: 3 }, { ...field, channel: 4 }])
    assert.equal((await submit(invalid)).result.isError, true);
});
