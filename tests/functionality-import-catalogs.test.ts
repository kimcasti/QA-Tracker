import assert from 'node:assert/strict';
import './support/spanishI18n';
import test from 'node:test';
import { syncImportedCatalog } from '../src/modules/settings/services/importedCatalogs';
import {
  buildImportCatalogNames,
  collectImportCatalogIssues,
  getImportNamesToCreate,
  resolveImportedCatalogNames,
  type ImportCatalogDecision,
} from '../src/utils/functionalityImportCatalogs';
import { mapImportedRowsToFunctionalities } from '../src/utils/functionalityImportMapping';

const modules = ['Catálogo', 'Acceso'];
const roles = ['Administrador'];

test('names that only differ in case, accents or spaces are linked without asking', () => {
  const issues = collectImportCatalogIssues(
    [{ 'Módulo': '  catalogo ', Roles: 'ADMINISTRADOR' }, { 'Módulo': 'Acceso', Roles: '' }],
    modules,
    roles,
  );
  assert.deepEqual(issues.modules.unknown, []);
  assert.deepEqual(issues.roles.unknown, []);
  assert.equal(issues.modules.aliases.get('catalogo'), 'Catálogo');
  assert.equal(issues.modules.aliases.get('acceso'), 'Acceso');
  assert.equal(issues.roles.aliases.get('administrador'), 'Administrador');
});

test('unknown names are grouped with their row count, in file order', () => {
  const issues = collectImportCatalogIssues(
    [
      { 'Módulo': 'Pagos', Roles: 'Vendedor, Cajero' },
      { 'Módulo': '', Roles: 'Todos' },
      { 'Módulo': '  PAGOS ', Roles: ['vendedor', ' ', 'Vendedor'] },
      { 'Módulo': 'Envíos', Roles: ' , ' },
    ],
    modules,
    roles,
  );
  assert.deepEqual(issues.modules.unknown, [
    { key: 'pagos', name: 'Pagos', rows: 2 },
    { key: 'envios', name: 'Envíos', rows: 1 },
  ]);
  assert.deepEqual(issues.roles.unknown, [
    { key: 'vendedor', name: 'Vendedor', rows: 2 },
    { key: 'cajero', name: 'Cajero', rows: 1 },
  ]);
});

test('«Todos» is only a role when the project has it', () => {
  const issues = collectImportCatalogIssues([{ Roles: 'todos' }], modules, ['Todos']);
  assert.equal(issues.roles.aliases.get('todos'), 'Todos');
  assert.deepEqual(issues.roles.unknown, []);
});

test('the decisions rename, link or drop modules and roles before saving', () => {
  const rows = [
    { Funcionalidad: 'A', 'Módulo': 'pagos', Roles: 'vendedor, Cajero, Invitado, administrador' },
    { Funcionalidad: 'B', 'Módulo': 'Envíos', Roles: 'Cajero' },
    { Funcionalidad: 'C', 'Módulo': 'Otro', Roles: '' },
    { Funcionalidad: 'D', 'Módulo': '', Roles: 'Administrador' },
    { Funcionalidad: 'E', 'Módulo': 'catalogo', Roles: '' },
  ];
  const issues = collectImportCatalogIssues(rows, modules, roles);
  const moduleDecisions = new Map<string, ImportCatalogDecision>([
    ['pagos', { action: 'create' }],
    ['envios', { action: 'link', target: 'Acceso' }],
    ['otro', { action: 'skip' }],
  ]);
  const roleDecisions = new Map<string, ImportCatalogDecision>([
    ['vendedor', { action: 'create' }],
    ['cajero', { action: 'link', target: 'Administrador' }],
    ['invitado', { action: 'skip' }],
  ]);
  assert.deepEqual(getImportNamesToCreate(issues.modules.unknown, moduleDecisions), ['pagos']);
  const result = resolveImportedCatalogNames(
    mapImportedRowsToFunctionalities(rows, 'p1', []).functionalities,
    {
      modules: buildImportCatalogNames(issues.modules, moduleDecisions, new Map([['pagos', 'Pagos']])),
      roles: buildImportCatalogNames(issues.roles, roleDecisions, new Map([['vendedor', 'vendedor']])),
    },
  );
  assert.deepEqual(result.map(item => item.module), ['Pagos', 'Acceso', 'Otro', 'Importado', 'Catálogo']);
  assert.deepEqual(result.map(item => item.roles), [
    ['vendedor', 'Administrador'],
    ['Administrador'],
    ['Todos'],
    ['Administrador'],
    ['Todos'],
  ]);
});

test('a name written exactly like a project one is not moved to a similar one', () => {
  const rows = [{ Funcionalidad: 'A', 'Módulo': 'Catalogo' }, { Funcionalidad: 'B', 'Módulo': 'Catálogo' }];
  const issues = collectImportCatalogIssues(rows, ['Catálogo', 'Catalogo'], []);
  const resolved = resolveImportedCatalogNames(
    mapImportedRowsToFunctionalities(rows, 'p1', []).functionalities,
    {
      modules: buildImportCatalogNames(issues.modules, new Map(), new Map()),
      roles: buildImportCatalogNames(issues.roles, new Map(), new Map()),
    },
  );
  assert.deepEqual(resolved.map(item => item.module), ['Catalogo', 'Catálogo']);
});

function catalog(initial: string[], persist = true) {
  const stored = initial.map(name => ({ name, projectId: 'p1' }));
  const saved: unknown[] = [];
  let reads = 0;
  return {
    saved,
    reads: () => reads,
    io: {
      list: async () => {
        reads += 1;
        return [...stored, { name: 'Envíos', projectId: 'other' }];
      },
      save: async (item: { name: string; projectId: string }) => {
        saved.push(item);
        if (persist) stored.push(item);
      },
    },
  };
}

test('only the missing names are created and existing ones are reused', async () => {
  const h = catalog(['Pagos']);
  const result = await syncImportedCatalog('p1', ['pagos', 'Envíos', 'envios'], h.io);
  assert.deepEqual(h.saved, [{ id: '', projectId: 'p1', name: 'Envíos', description: '' }]);
  assert.deepEqual(result.createdNames, ['Envíos']);
  assert.deepEqual([...result.names], [['pagos', 'Pagos'], ['envios', 'Envíos']]);
});

test('with nothing to create the catalog is not queried', async () => {
  const h = catalog([]);
  await syncImportedCatalog('p1', [], h.io);
  assert.equal(h.reads(), 0);
});

test('a name that does not show up after creating it stops the import', async () => {
  const h = catalog([], false);
  await assert.rejects(
    syncImportedCatalog('p1', ['Pagos'], h.io),
    /No se importaron las funcionalidades/,
  );
});
