import assert from 'node:assert/strict';
import './support/spanishI18n';
import test from 'node:test';
import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import i18n from '../src/i18n/i18n';
import {
  findMissingRequiredImportColumns,
  getImportedColumnValue,
  isBlankImportedRow,
} from '../src/utils/functionalityImportColumns';
import { buildFunctionalityExportData } from '../src/utils/functionalityExportData';
import { parseFunctionalityImportFile } from '../src/utils/functionalityImportFile';
import { mapImportedRowsToFunctionalities } from '../src/utils/functionalityImportMapping';
import {
  collectImportedValueSubstitutions,
  importedToday,
  resolveImportedDate,
  summarizeImportedValueSubstitutions,
} from '../src/utils/functionalityImportValues';
import {
  FUNCTIONALITY_DEVELOPMENT_STATUSES,
  ImpactLevel,
  Priority,
  ProbabilityLevel,
  RiskLevel,
  TestType,
  type Functionality,
} from '../src/types';

const map = (rows: Array<Record<string, unknown>>) =>
  mapImportedRowsToFunctionalities(rows, 'P', ['Sprint 1']).functionalities;

test('las cabeceras se reconocen sin distinguir mayúsculas, tildes, espacios ni guiones', () => {
  const [item] = map([
    {
      'MODULO': 'Acceso',
      '  funcionalidad ': 'Entrar',
      'roles-autorizados': 'QA, Admin',
      'REGRESION': 'si',
      'es_core': 'Sí',
      'SMOKE': 'yes',
      'ultimo   cambio funcional': '2026-01-02',
      'fecha de entrega': '2026-03-15',
      'SPRINT': 'sprint 1',
      'jira key': 'QA-1',
      'JIRA TYPE': 'Historia',
    },
  ]);
  assert.equal(item.module, 'Acceso');
  assert.equal(item.name, 'Entrar');
  assert.deepEqual(item.roles, ['QA', 'Admin']);
  assert.deepEqual([item.isCore, item.isRegression, item.isSmoke], [true, true, true]);
  assert.equal(item.lastFunctionalChangeAt, '2026-01-02');
  assert.equal(item.deliveryDate, '2026-03-15');
  assert.equal(item.sprint, 'Sprint 1');
  assert.equal(item.jiraIssueKey, 'QA-1');
  assert.equal(item.jiraIssueType, 'Historia');
});

test('los alias respetan su orden y los vacíos pasan al siguiente', () => {
  const row = { Resumen: 'De Jira', Funcionalidad: 'Propia', ID: '', 'Issue key': 'QA-9' };
  assert.equal(getImportedColumnValue(row, 'name'), 'Propia');
  assert.equal(getImportedColumnValue({ ...row, Funcionalidad: '' }, 'name'), 'De Jira');
  assert.equal(getImportedColumnValue(row, 'id'), 'QA-9');
});

test('una exportación en es y en en se reimporta sin perder datos', async () => {
  const items: Functionality[] = FUNCTIONALITY_DEVELOPMENT_STATUSES.map((status, index) => ({
    id: `ACCE-0${index}`,
    projectId: 'P',
    module: 'Acceso',
    name: `Funcionalidad ${index}`,
    jiraIssueKey: `QA-${index}`,
    jiraTaskUrl: `https://example.com/browse/QA-${index}`,
    jiraIssueType: 'Historia',
    roles: ['QA'],
    testTypes: [TestType.FUNCTIONAL],
    isCore: index % 2 === 0,
    isRegression: true,
    isSmoke: false,
    lastFunctionalChangeAt: '2026-01-02',
    deliveryDate: '2026-03-15',
    status,
    priority: Object.values(Priority)[index % 4],
    impactLevel: Object.values(ImpactLevel)[index % 3],
    probabilityLevel: Object.values(ProbabilityLevel)[index % 3],
    riskLevel: RiskLevel.LOW,
    sprint: 'Sprint 1',
  }));
  try {
    for (const language of ['es', 'en']) {
      await i18n.changeLanguage(language);
      const exported = buildFunctionalityExportData(items);
      assert.deepEqual(findMissingRequiredImportColumns(exported), [], language);
      assert.deepEqual(collectImportedValueSubstitutions(exported), [], language);
      map(exported).forEach((item, index) => {
        const { testTypes, riskLevel, ...expected } = items[index];
        const actual = Object.fromEntries(
          Object.keys(expected).map(key => [key, item[key as keyof Functionality]]),
        );
        assert.deepEqual(actual, expected, language);
      });
    }
  } finally {
    await i18n.changeLanguage('es');
  }
});

test('detecta la columna obligatoria ausente mirando las cabeceras, no los valores', () => {
  assert.deepEqual(findMissingRequiredImportColumns([{ Módulo: 'A' }]).map(column => column.id), ['name']);
  assert.deepEqual(findMissingRequiredImportColumns([{ Módulo: 'A' }, { FUNCIONALIDAD: '' }]), []);
});

test('una fila sin datos en las columnas reconocidas está en blanco', () => {
  assert.equal(isBlankImportedRow({ Funcionalidad: '', Módulo: '  ', Notas: 'ignorada' }), true);
  assert.equal(isBlankImportedRow({ Funcionalidad: '', Core: false }), false);
  assert.equal(isBlankImportedRow({ Funcionalidad: 'Entrar' }), false);
});

test('las fechas admiten serie de Excel, Date, ISO y día/mes/año', () => {
  for (const value of [46096, 46096.75, 46095.9998, new Date(2026, 2, 15), '2026-03-15', '15/03/2026', '15/3/2026']) {
    assert.deepEqual(resolveImportedDate(value), { value: '2026-03-15', recognized: true }, String(value));
  }
  assert.equal(resolveImportedDate('03/04/2026').value, '2026-04-03', 'día primero si es ambiguo');
  for (const value of ['2026-03-15T00:00:00.000Z', '2026-03-15 10:30', '2026-03-15T23:59-05:00']) {
    assert.deepEqual(resolveImportedDate(value), { value: '2026-03-15', recognized: true }, value);
  }
  for (const value of ['2026-02-31T10:00:00Z', '2026-03-15 por la tarde', '15/03/2026 10:30']) {
    assert.deepEqual(resolveImportedDate(value), { value: '', recognized: false }, value);
  }
  for (const value of ['mañana', '2026', '31/02/2026', '2026-13-01', '15/03/26', -1, 1e9]) {
    assert.deepEqual(resolveImportedDate(value), { value: '', recognized: false }, String(value));
  }
  assert.deepEqual(resolveImportedDate(''), { value: '', recognized: true });
});

test('una fecha no reconocida se anuncia y se guarda exactamente como se anuncia', () => {
  const rows = [{ Funcionalidad: 'A', 'Fecha Entrega': 'pronto', 'Último Cambio Funcional': 'ayer' }];
  const substitutions = collectImportedValueSubstitutions(rows);
  assert.deepEqual(
    substitutions.map(item => [item.row, item.field, item.raw, item.replacement]),
    [
      [2, 'Fecha Entrega', 'pronto', importedToday()],
      [2, 'Último Cambio Funcional', 'ayer', ''],
    ],
  );
  assert.deepEqual(summarizeImportedValueSubstitutions(substitutions).lines, [
    'Fila 2 · Fecha Entrega: «pronto» se importará como la fecha de hoy',
    'Fila 2 · Último Cambio Funcional: «ayer» se importará como vacío',
  ]);
  const [item] = map(rows);
  assert.equal(item.deliveryDate, substitutions[0].replacement);
  assert.equal(item.lastFunctionalChangeAt, substitutions[1].replacement);
});

test('la fecha de entrega por defecto es la local, no la de UTC', t => {
  // 23:30 locales del 15: en zonas al oeste de UTC ya es 16 en UTC.
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 2, 15, 23, 30).getTime() });
  assert.equal(dayjs().format('YYYY-MM-DD'), '2026-03-15');
  assert.equal(map([{ Funcionalidad: 'A' }])[0].deliveryDate, '2026-03-15');
});

test('ida y vuelta con SheetJS: celda de fecha de xlsx/xls y texto de CSV', async () => {
  // Una celda de fecha de Excel es un número de serie con formato.
  const sheet = XLSX.utils.aoa_to_sheet([['Funcionalidad', 'Fecha Entrega'], ['A', 46096]]);
  sheet.B2.z = 'yyyy-mm-dd';
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Hoja');
  const files: Array<[string, ArrayBuffer]> = [
    ['a.xlsx', XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })],
    ['a.xls', XLSX.write(workbook, { type: 'array', bookType: 'biff8' })],
    ['a.csv', new TextEncoder().encode('Funcionalidad,Fecha Entrega\nA,2026-03-15\n').buffer as ArrayBuffer],
  ];
  for (const [name, content] of files) {
    const rows = await parseFunctionalityImportFile(content, name);
    assert.equal(map(rows)[0].deliveryDate, '2026-03-15', name);
  }
});

test('un CSV conserva el texto y el número de fila; el día va primero', async () => {
  const csv = 'ID,Funcionalidad,Fecha Entrega\n001,A,03/04/2026\n';
  const rows = await parseFunctionalityImportFile(
    new TextEncoder().encode(csv).buffer as ArrayBuffer,
    'a.csv',
  );
  assert.equal(rows[0].__rowNum__, 1);
  assert.equal(map(rows)[0].id, '001');
  assert.equal(map(rows)[0].deliveryDate, '2026-04-03');
});

const UTF8_CSV = 'ID,Módulo,Funcionalidad,Regresión,Prioridad,Último Cambio Funcional\nA-1,Sesión,Acción,Sí,Crítico,2026-01-02\n';
const toBuffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;

test('un CSV con tildes se reconoce en UTF-8 (con o sin BOM) y en Windows-1252', async () => {
  const encodings: Array<[string, Uint8Array]> = [
    ['UTF-8 sin BOM', new TextEncoder().encode(UTF8_CSV)],
    ['UTF-8 con BOM', new TextEncoder().encode(`\uFEFF${UTF8_CSV}`)],
    // En estos caracteres Windows-1252 coincide con latin1.
    ['Windows-1252', Uint8Array.from(Buffer.from(UTF8_CSV, 'latin1'))],
  ];
  for (const [label, bytes] of encodings) {
    const rows = await parseFunctionalityImportFile(toBuffer(bytes), 'a.csv');
    assert.equal(Object.keys(rows[0])[0], 'ID', label);
    assert.deepEqual(collectImportedValueSubstitutions(rows), [], label);
    const [item] = map(rows);
    assert.deepEqual(
      [item.id, item.module, item.name, item.isRegression, item.priority, item.lastFunctionalChangeAt],
      ['A-1', 'Sesión', 'Acción', true, Priority.CRITICAL, '2026-01-02'],
      label,
    );
  }
});

test('solo una exportación de Jira cuenta como filas de Jira; la clave propia se conserva', () => {
  const own = mapImportedRowsToFunctionalities(
    [{ ID: 'A-1', Funcionalidad: 'Entrar', 'Jira Key': 'QA-1', 'Jira Tipo': 'Historia' }],
    'P',
    [],
  );
  assert.equal(own.jiraRowsDetected, 0);
  assert.equal(own.functionalities[0].jiraIssueKey, 'QA-1');
  assert.equal('isJiraRow' in own.functionalities[0], false);

  const jira = mapImportedRowsToFunctionalities(
    [{ 'Issue key': 'QA-2', Summary: 'Desde Jira' }, { Summary: 'Sin clave' }],
    'P',
    [],
  );
  assert.equal(jira.jiraRowsDetected, 1);
});
