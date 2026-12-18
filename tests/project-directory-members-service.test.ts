import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'project-directory-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export * from './src/modules/participant-directory/services/participantDirectoryService'; export { Http } from './src/config/http';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://project-directory.invalid' }) } }).outputFiles[0].text);
const service = createRequire(import.meta.url)(filename);
test.after(() => rmSync(dir, { recursive: true, force: true }));

function stub() {
  const calls: Array<{ url: string; params: unknown }> = [];
  service.Http.defaults.adapter = async (config: any) => {
    calls.push({ url: config.url, params: config.params });
    return { config, data: { data: [{ id: '1', fullName: 'Ana' }] }, status: 200, statusText: 'OK', headers: {} };
  };
  return calls;
}

test('el directorio del proyecto pide solo ese projectId; el general no manda parámetros', async () => {
  const calls = stub();
  assert.equal((await service.getProjectDirectoryMembers('project-a'))[0].fullName, 'Ana');
  await service.getParticipantDirectoryMembers();
  assert.deepEqual(calls, [
    { url: '/api/participant-directory/members', params: { projectId: 'project-a' } },
    { url: '/api/participant-directory/members', params: undefined },
  ]);
});
