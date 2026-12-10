import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

let runtime: any;
function load() {
  if (runtime) return runtime;
  assert.ok(process.env.QA_SECURITY_SCRATCH);
  const dir = mkdtempSync(join(process.env.QA_SECURITY_SCRATCH, 'exploratory-save-'));
  const file = join(dir, 'service.cjs');
  const bundle = buildSync({ stdin: { contents: "export * from './src/modules/test-runs/services/testRunsService'; export {Http} from './src/config/http';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://exploratory.invalid' }) } });
  writeFileSync(file, bundle.outputFiles[0].text);runtime = createRequire(import.meta.url)(file);
  test.after(() => rmSync(dir, { recursive: true, force: true }));return runtime;
}
const notebook = () => ({ schemaVersion: 1, revision: 0, state: 'active', conclusionsHtml: '', functionalityStates: { F1: 'pending' }, notes: [{ id: 'note-1', functionalityId: 'F1', type: 'Bug', title: 'Synthetic bug', contentHtml: '<p>Observed</p>', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }] });
function fixture(kind: 'good' | 'badAck' | 'badReadback' | 'conflict' = 'good') {
  const s = load(),calls: any[]=[];
  s.Http.defaults.adapter = async (config: any) => {
    const reply = (data: unknown) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
    calls.push({ method: config.method, url: config.url, data: config.data ? JSON.parse(config.data) : undefined });
    if (config.method === 'put') {
      if (kind === 'conflict') throw Object.assign(new Error('Revision conflict'), { response: { status: 409 } });
      return reply({ data: kind === 'badAck' ? { ...notebook(), revision: 0 } : { ...notebook(), revision: 1 } });
    }
    return reply({ data: { documentId: 'run-1', exploratoryNotebook: kind === 'badReadback' ? null : { ...notebook(), revision: 1 } } });
  };
  return { s, calls };
}
test('notebook persistence sends expected revision then reads back exact run before success', async () => {
  const f=fixture();assert.equal(typeof f.s.saveExploratoryNotebook,'function','Notebook persistence operation is required');
  const saved=await f.s.saveExploratoryNotebook('run-1',notebook(),0);
  assert.equal(saved.revision,1);assert.equal(f.calls.length,2);
  assert.equal(f.calls[0].url,'/api/test-runs/run-1/exploration');assert.equal(f.calls[0].data.data.expectedRevision,0);
  assert.equal(f.calls[1].url,'/api/test-runs/run-1');
});
for(const kind of ['badAck','badReadback'] as const)test(`${kind}: committed write remains uncertain, not success`,async()=>{
  const f=fixture(kind);assert.equal(typeof f.s.saveExploratoryNotebook,'function');
  await assert.rejects(f.s.saveExploratoryNotebook('run-1',notebook(),0),(error:any)=>{assert.equal(error.uncertain,true);return true});
});
test('known conflict propagates without retry or pretending the write succeeded',async()=>{
  const f=fixture('conflict');assert.equal(typeof f.s.saveExploratoryNotebook,'function');
  await assert.rejects(f.s.saveExploratoryNotebook('run-1',notebook(),0),/Revision conflict/);assert.equal(f.calls.length,1);
});
