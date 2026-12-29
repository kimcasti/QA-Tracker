import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'project-context-only-'));
const filename = join(dir, 'helpers.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export { buildProjectContextFields } from './src/components/about/projectEditHelpers';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://context-only.invalid' }) } }).outputFiles[0].text);
const { buildProjectContextFields } = createRequire(import.meta.url)(filename);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('el modo contexto solo arma las cinco claves del contexto, aunque el formulario traiga más', () => {
  const fields = buildProjectContextFields({
    name: 'Nombre', description: 'D', version: '1', status: 'active', teamMembers: ['Ana'], environments: [],
    applicationCreatedAt: null, serviceBillingPhases: [],
    applicationType: 'web',
    designSystem: { library: 'antd', version: '5.x', customLibrary: '' },
    purpose: '  Objetivo  ',
    coreRequirements: ['  Login   seguro ', '', 'Reportes'],
    businessRules: ['Norma  1', ' ', 'Norma 2'],
  });
  assert.deepEqual(Object.keys(fields).sort(), ['applicationType', 'businessRules', 'coreRequirements', 'designSystem', 'purpose']);
  assert.equal(fields.purpose, 'Objetivo');
  assert.deepEqual(fields.coreRequirements, ['Login seguro', 'Reportes']);
  assert.equal(fields.businessRules, 'Norma 1\nNorma 2');
  assert.deepEqual(fields.designSystem, { library: 'antd', version: '5.x', customLibrary: null });
});

test('el modo contexto envía null para tipo y sistema de diseño vacíos', () => {
  const fields = buildProjectContextFields({ applicationType: undefined, designSystem: undefined, purpose: '', coreRequirements: undefined, businessRules: undefined });
  assert.deepEqual(fields, { applicationType: null, designSystem: null, purpose: '', coreRequirements: [], businessRules: '' });
});

test('ProjectEditModal en modo contexto guarda por saveContext, oculta el resto y no consulta participantes ni cuentas', () => {
  const modal = read('components/about/ProjectEditModal.tsx');
  assert.match(modal, /contextOnly\?: boolean/);
  assert.match(modal, /onOk=\{!isViewer \? \(contextOnly \? handleSaveContext : handleSaveProject\) : undefined\}/);
  assert.match(modal, /saveContext\(\{\s+documentId: project\.documentId,\s+fields: buildProjectContextFields\(values\),/);
  assert.match(modal, /useParticipantDirectoryMembers\(!contextOnly\)/);
  assert.match(modal, /useEnvironmentAccounts\(project\.documentId, open && !contextOnly\)/);
  assert.match(modal, /\{contextOnly \? null : <>/);
});

test('AboutView: el contexto lo edita quien tiene canEditProjectContext; el developer no monta el modal; contextOnly solo sin editar el proyecto', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /canEdit=\{canEditProjectContext\}/);
  assert.match(about, /isCollaborator && !canEditProjectContext \? null : <ProjectEditModal/);
  assert.match(about, /contextOnly=\{!canEditProject\}/);
});
