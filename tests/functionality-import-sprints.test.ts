import assert from 'node:assert/strict';
import i18n from './support/spanishI18n';
import { File } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { syncImportedSprints } from '../src/modules/settings/services/importedSprints';
import * as importValues from '../src/utils/functionalityImportValues';
import * as importColumns from '../src/utils/functionalityImportColumns';
import * as importCatalogs from '../src/utils/functionalityImportCatalogs';
import { syncImportedCatalog } from '../src/modules/settings/services/importedCatalogs';
import * as importFile from '../src/utils/functionalityImportFile';
import { mapImportedRowsToFunctionalities } from '../src/utils/functionalityImportMapping';
import { calculateRiskLevel } from '../src/modules/functionalities/utils/riskMatrix';
import { ImpactLevel, ProbabilityLevel, TestStatus, Priority, RiskLevel, TestType } from '../src/types';
import type { Functionality, Sprint } from '../src/types';

// Run the actual file handler and its useSprints binding with the real parser and
// row mappers. No component rendering, dotenv, service bootstrap, HTTP transport or sockets.
const source = ts.createSourceFile('FunctionalityList.tsx', readFileSync(
  new URL('../src/components/FunctionalityList.tsx', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = source.statements.find((node): node is ts.FunctionDeclaration =>
  ts.isFunctionDeclaration(node) && node.name?.text === 'FunctionalityList');
assert.ok(component?.body, 'real FunctionalityList component must be found');
const handler = component.body.statements.find(node => ts.isVariableStatement(node) &&
  node.declarationList.declarations.some(declaration => declaration.name.getText(source) === 'handleImport'));
assert.ok(handler, 'real file import handler must be extracted');
const sprintHook = component.body.statements.find(node => ts.isVariableStatement(node) &&
  node.declarationList.declarations.some(declaration => declaration.initializer &&
    ts.isCallExpression(declaration.initializer) && declaration.initializer.expression.getText(source) === 'useSprints'));
assert.ok(sprintHook, 'real useSprints destructuring must be extracted');
const helperNames = ['resolveImportedFunctionalityIds'];
const helpers = helperNames.map(name => {
  const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(declaration, `real ${name} declaration must be extracted`);
  return declaration.getText(source);
}).join('\n');
const code = ts.transpileModule(`${helpers}\n${sprintHook.getText(source)}\n${handler.getText(source)}\nhandleImport;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText;
const hasSyncImport = source.statements.some(node => ts.isImportDeclaration(node) &&
  ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith('/importedSprints') &&
  node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) &&
  node.importClause.namedBindings.elements.some(item => item.name.text === 'syncImportedSprints'));

const rows = [
  { 'Issue key': 'SYN-1', Summary: 'Synthetic new sprint', Sprint: ' sprint NEW ' },
  { 'Issue key': 'SYN-2', Summary: 'Synthetic same sprint', Sprint: 'SPRINT   new' },
  { 'Issue key': 'SYN-3', Summary: 'Synthetic existing sprint', Sprint: 'SPRINT EXISTING' },
];
const sprint = (name: string): Sprint => ({ id: name, projectId: 'project-synthetic', name,
  startDate: '', endDate: '', status: 'Planeado', objective: '' });

type CatalogItem = { id: string; projectId: string; name: string; description: string };
type CatalogPrompt = {
  issues: importCatalogs.ImportCatalogIssues;
  settle: (decisions: importCatalogs.ImportCatalogDecisions | null) => void;
};

function harness(
  failure?: 'list' | 'create' | 'readback' | 'unverified',
  options: { decide?: (issues: importCatalogs.ImportCatalogIssues) => importCatalogs.ImportCatalogDecisions | null } = {},
) {
  const modules: CatalogItem[] = [{ id: 'm1', projectId: 'project-synthetic', name: 'Catálogo', description: '' }];
  const roles: CatalogItem[] = [];
  const events: string[] = [];
  const writes: Sprint[] = [];
  const imports: Functionality[][] = [];
  const notices: Array<{ type: string; content: unknown }> = [];
  const modals: Array<{ content: unknown }> = [];
  const errors: unknown[][] = [];
  const busy: boolean[] = [];
  const windowState: { open: boolean; error: string | null } = { open: true, error: null };
  const stored = [sprint('Sprint existing')];
  let reads = 0;
  let reader: Reader | undefined;
  class Reader {
    onload?: (event: { target: { result: string } }) => Promise<void>;
    file?: File;
    constructor() { reader = this; }
    readAsText(file: File) { this.file = file; }
    readAsArrayBuffer() { assert.fail('TXT fixture must use readAsText'); }
  }
  const refetch = async () => {
    reads += 1;
    events.push(reads === 1 ? 'list' : 'readback');
    if (failure === 'list' || (failure === 'readback' && reads > 1)) {
      return { data: undefined, error: new Error('Synthetic sprint read failed') };
    }
    return { data: stored.map(item => ({ ...item })), error: null };
  };
  const save = async (item: Sprint) => {
    events.push('create');
    writes.push(item);
    if (failure === 'create') throw new Error('Synthetic sprint create failed');
    const created = { ...item, id: 'new-sprint', name: 'Sprint NEW' };
    if (failure !== 'unverified') stored.push(created);
    return created;
  };
  const handleImport = runInNewContext(code, {
    FileReader: Reader, projectId: 'project-synthetic', t: i18n.t.bind(i18n), tr: (key: string, options?: Record<string, unknown>) => i18n.t(key, options),
    useSprints: (projectId: string) => {
      assert.equal(projectId, 'project-synthetic');
      return { data: [], refetch, save };
    },
    // Deliberately stale hook cache: the handler must use verified fresh names.
    configuredSprintNames: [], allFunctionalities: [],
    // Module and role catalogs: the sprint rows name none, so nothing is asked or created.
    refetchModules: async () => ({ data: modules.map(item => ({ ...item })), error: null }),
    refetchRoles: async () => ({ data: roles.map(item => ({ ...item })), error: null }),
    saveImportedModule: async (item: CatalogItem) => { events.push('createModule'); modules.push({ ...item, id: item.name }); },
    saveImportedRole: async (item: CatalogItem) => { events.push('createRole'); roles.push({ ...item, id: item.name }); },
    setCatalogPrompt: (next: unknown) => {
      if (typeof next === 'function') return;
      events.push('askCatalogs');
      assert.ok(options.decide, 'unexpected catalog prompt');
      (next as CatalogPrompt).settle(options.decide((next as CatalogPrompt).issues));
    },
    ...importCatalogs, syncImportedCatalog,
    ...(hasSyncImport ? { syncImportedSprints } : {}),
    ...importValues, ...importColumns, ...importFile, mapImportedRowsToFunctionalities,
    setImportFileError: (error: string | null) => { windowState.error = error; },
    setIsImportModalOpen: (open: boolean) => { windowState.open = open; },
    toApiError: (error: Error) => ({ message: error.message }),
    buildNextFunctionalityCode: () => assert.fail('unique synthetic issue keys need no generated IDs'),
    bulkAdd: async (items: Functionality[]) => {
      events.push('bulkAdd');
      imports.push(items);
      return items.length;
    },
    setIsImporting: (value: boolean) => busy.push(value),
    message: {
      open: (notice: { type: string; content: unknown }) => notices.push(notice),
      destroy: () => {},
      warning: (content: unknown) => notices.push({ type: 'warning', content }),
      error: (content: unknown) => notices.push({ type: 'error', content }),
    },
    Modal: { info: (modal: { content: unknown }) => modals.push(modal) },
    React: { createElement: (_type: unknown, _props: unknown, ...children: unknown[]) => ({ children }) },
    console: { error: (...args: unknown[]) => errors.push(args) },
  }) as (file: File) => boolean;
  return {
    events, writes, imports, notices, modals, errors, busy, windowState,
    async upload(content: unknown[] = rows) {
      const file = new File([JSON.stringify(content)], 'synthetic-sprints.txt', { type: 'text/plain' });
      assert.equal(handleImport(file), false, 'Upload must not submit the file automatically');
      assert.ok(reader?.onload, 'actual handler must register FileReader.onload');
      assert.equal(reader.file, file);
      await reader.onload({ target: { result: await file.text() } });
    },
  };
}

function visibleText(value: unknown): string {
  if (value == null || typeof value === 'boolean') return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(visibleText).join(' ');
  if (typeof value === 'object' && 'children' in value) return visibleText(value.children);
  return '';
}

test('actual TXT import lists, creates once and verifies canonical sprints before bulkAdd', async t => {
  const h = harness();
  await h.upload();
  assert.deepEqual(h.events, ['list', 'create', 'readback', 'bulkAdd']);
  assert.equal(h.writes.length, 1, 'case/whitespace variants must create a single sprint');
  assert.equal(h.writes[0].projectId, 'project-synthetic');
  assert.equal(h.imports.length, 1);
  assert.deepEqual(Array.from(h.imports[0], item => item.sprint), ['Sprint NEW', 'Sprint NEW', 'Sprint existing']);
  const summary = h.modals.map(modal => visibleText(modal.content)).join(' ');
  assert.doesNotMatch(summary, /no existe en la configuraci[oó]n|requieren revisi[oó]n manual/i);
  assert.match(summary, /1\s+sprints?\s+cread[oa]s?/i, 'summary must disclose exactly one created sprint');
  assert.equal(h.notices.filter(notice => notice.type === 'warning' || notice.type === 'error').length, 0);
  assert.equal(h.errors.length, 0);
  assert.deepEqual(h.busy, [true, false]);
  assert.deepEqual(h.windowState, { open: false, error: null }, 'a valid file closes the import window');
  t.diagnostic(JSON.stringify({ events: h.events, assignedSprints: h.imports[0].map(item => item.sprint), summary }));
});

for (const failure of ['list', 'create', 'readback', 'unverified'] as const) {
  test(`actual TXT import blocks bulkAdd when sprint sync fails: ${failure}`, async t => {
    const h = harness(failure);
    await h.upload();
    assert.equal(h.imports.length, 0, 'no functionality write is allowed before successful sprint verification');
    assert.deepEqual(h.events, failure === 'list' ? ['list'] : failure === 'create'
      ? ['list', 'create'] : ['list', 'create', 'readback']);
    assert.equal(h.notices.filter(notice => notice.type === 'success').length, 0);
    assert.equal(h.notices.filter(notice => notice.type === 'error').length, 1);
    assert.equal(h.modals.length, 0);
    assert.equal(h.errors.length, 1);
    assert.deepEqual(h.busy, [true, false]);
    t.diagnostic(JSON.stringify({ failure, events: h.events, functionalityWrites: h.imports.length }));
  });
}

test('a file without the required column imports nothing, creates no sprint and keeps the window open', async () => {
  const h = harness();
  await h.upload([{ Modulo: 'Synthetic', Sprint: 'Sprint NEW' }]);
  assert.deepEqual(h.events, []);
  assert.equal(h.writes.length, 0);
  assert.equal(h.imports.length, 0);
  assert.equal(h.windowState.open, true);
  assert.match(h.windowState.error ?? '', /no tiene la columna «Funcionalidad»/);
  assert.deepEqual(h.busy, [true, false]);
});

test('blank rows are discarded before syncing sprints and saving', async () => {
  const h = harness();
  await h.upload([...rows, { 'Issue key': '', Summary: '   ', Sprint: '' }]);
  assert.equal(h.imports[0].length, rows.length);
});

const catalogRows = [
  { ID: 'CAT-1', Funcionalidad: 'Cobrar', 'Módulo': 'Pagos', Roles: 'Vendedor', Sprint: 'Sprint NEW' },
  { ID: 'CAT-2', Funcionalidad: 'Listar', 'Módulo': 'catalogo', Roles: 'vendedor', Sprint: '' },
];

test('cancelling the module and role prompt writes nothing', async () => {
  const h = harness(undefined, { decide: () => null });
  await h.upload(catalogRows);
  assert.deepEqual(h.events, ['askCatalogs']);
  assert.equal(h.imports.length, 0);
  assert.equal(h.writes.length, 0);
  assert.deepEqual(h.busy, [true, false]);
});

test('chosen modules and roles are created after sprints and before bulkAdd', async () => {
  const create = (entries: importCatalogs.ImportCatalogEntry[]) =>
    new Map(entries.map(entry => [entry.key, { action: 'create' as const }]));
  const h = harness(undefined, {
    decide: issues => ({ modules: create(issues.modules.unknown), roles: create(issues.roles.unknown) }),
  });
  await h.upload(catalogRows);
  assert.deepEqual(h.events, ['askCatalogs', 'list', 'create', 'readback', 'createModule', 'createRole', 'bulkAdd']);
  assert.deepEqual(Array.from(h.imports[0], item => item.module), ['Pagos', 'Catálogo']);
  assert.deepEqual(Array.from(h.imports[0], item => Array.from(item.roles)), [['Vendedor'], ['Vendedor']]);
  assert.equal(h.errors.length, 0);
});
