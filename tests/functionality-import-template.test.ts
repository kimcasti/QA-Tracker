import assert from 'node:assert/strict';
import './support/spanishI18n';
import test from 'node:test';
import i18n from '../src/i18n/i18n';
import {
  FUNCTIONALITY_IMPORT_COLUMNS,
  findMissingRequiredImportColumns,
  foldImportedText,
} from '../src/utils/functionalityImportColumns';
import { mapImportedRowsToFunctionalities } from '../src/utils/functionalityImportMapping';
import { buildFunctionalityImportTemplate } from '../src/utils/functionalityImportTemplate';
import { collectImportedValueSubstitutions } from '../src/utils/functionalityImportValues';

const context = {
  modules: ['Módulo <Pagos & Cobros>'],
  sprints: ['Sprint Alfa', 'Sprint Beta'],
  roles: ['Auditor', 'Cajero'],
};
const aliases = new Set(FUNCTIONALITY_IMPORT_COLUMNS.flatMap(column => column.aliases).map(foldImportedText));

async function inEachLanguage(check: (language: string) => void) {
  try {
    for (const language of ['es', 'en']) {
      await i18n.changeLanguage(language);
      check(language);
    }
  } finally {
    await i18n.changeLanguage('es');
  }
}

test('la primera hoja trae solo cabeceras y la importación las reconoce todas', () =>
  inEachLanguage(language => {
    const { sheets } = buildFunctionalityImportTemplate(context);
    assert.equal(sheets[0].rows.length, 1, `${language}: sin filas de datos`);
    assert.equal(sheets[0].rows[0].length, 17);
    for (const header of sheets[0].rows[0]) {
      assert.ok(aliases.has(foldImportedText(header)), `${language}: ${header}`);
    }
  }));

test('nombres de hojas, archivo y orden de columnas', () => {
  const template = buildFunctionalityImportTemplate(context);
  assert.equal(template.fileName, 'Plantilla_Funcionalidades.xlsx');
  assert.deepEqual(template.sheets.map(sheet => sheet.name), ['Funcionalidades', 'Instrucciones', 'Ejemplo']);
  assert.deepEqual(template.sheets[0].rows[0], [
    'ID', 'Módulo', 'Funcionalidad', 'Roles', 'Core', 'Regresión', 'Smoke', 'Prioridad', 'Impacto',
    'Probabilidad', 'Estado', 'Sprint', 'Fecha Entrega', 'Último Cambio Funcional', 'Jira Key', 'Jira', 'Jira Tipo',
  ]);
});

test('la hoja de ejemplo se importa sin sustituciones ni columnas ausentes', () =>
  inEachLanguage(language => {
    const [headers, ...examples] = buildFunctionalityImportTemplate(context).sheets[2].rows;
    assert.equal(examples.length, 3);
    const rows = examples.map(values => Object.fromEntries(headers.map((header, i) => [header, values[i]])));
    assert.deepEqual(findMissingRequiredImportColumns(rows), [], language);
    assert.deepEqual(collectImportedValueSubstitutions(rows), [], language);
    const { functionalities } = mapImportedRowsToFunctionalities(rows, 'P', ['Sprint 1']);
    assert.equal(functionalities[0].deliveryDate, '2026-03-15');
    assert.equal(functionalities[1].deliveryDate, '2026-03-30');
  }));

test('las instrucciones listan módulos, sprints y roles, o dicen que no hay', () =>
  inEachLanguage(language => {
    const text = buildFunctionalityImportTemplate(context).sheets[1].rows.flat().join('\n');
    for (const name of [...context.modules, ...context.sprints, ...context.roles]) {
      assert.ok(text.includes(name), `${language}: ${name}`);
    }
    assert.doesNotMatch(text, /planning\.|\{\{/, `${language}: sin claves sin traducir`);
    const empty = buildFunctionalityImportTemplate({ modules: [], sprints: [], roles: [] })
      .sheets[1].rows.flat().join('\n');
    assert.match(empty, language === 'es' ? /Aún no hay módulos en Configuración/ : /no modules in Settings yet/);
  }));
