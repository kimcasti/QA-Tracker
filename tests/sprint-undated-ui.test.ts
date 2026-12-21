import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import dayjs from 'dayjs';
import ts from 'typescript';
import i18n from './support/spanishI18n';
import { formatShortDate } from '../src/modules/settings/utils/formatShortDate';

// Execute declarations from the real components, without hooks, services or a DOM.
function sourceFor(component: string) {
  return ts.createSourceFile(`${component}.tsx`, readFileSync(
    new URL(`../src/components/${component}.tsx`, import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}
function declaration(component: string, name: string) {
  const source = sourceFor(component);
  let result: ts.VariableDeclaration | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) result = node;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(result?.initializer, `actual ${component}.${name} must exist`);
  return result.initializer.getText(source);
}
function evaluate(expression: string, context: Record<string, unknown> = {}) {
  const code = ts.transpileModule(`const extracted = ${expression}; extracted;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText;
  return runInNewContext(code, {
    React, dayjs, Text: 'span', Space: 'span', Button: 'button',
    CalendarOutlined: () => null, EditOutlined: () => null,
    getStatusTag: () => null, isViewer: false, t: i18n.t.bind(i18n), formatShortDate, ...context,
  });
}
const undated = { id: 'sprint-imported', name: 'Sprint imported', projectId: 'project', startDate: '', endDate: '', status: 'Planeado' };
const dated = { ...undated, startDate: '2026-10-01', endDate: '2026-10-15' };
const components = ['Settings'];
function columns(component: string, context: Record<string, unknown> = {}) {
  return evaluate(declaration(component, 'sprintColumns'), context);
}

function openEditor(component: string, record: typeof undated) {
  let fields: any;
  let opened = false;
  const context = {
    activeTab: 'sprints', form: { setFieldsValue: (values: unknown) => { fields = values; } },
    setEditingItem: () => {},
    setIsModalVisible: (value: boolean) => { opened = value; },
  };
  evaluate(declaration(component, 'handleOpenModal'), context)(record);
  assert.equal(opened, true);
  return fields;
}

for (const component of components) {
  test(`${component} opens undated sprint with an undefined range, clearing previously configured dates`, () => {
    const configured = openEditor(component, dated);
    const field = 'period';
    assert.equal(configured[field][0].format('YYYY-MM-DD'), dated.startDate);
    assert.equal(configured[field][1].format('YYYY-MM-DD'), dated.endDate);
    for (const record of [undated, { ...undated, startDate: dated.startDate }, { ...undated, endDate: dated.endDate }]) {
      const fields = openEditor(component, record);
      assert.ok(Object.hasOwn(fields, field), 'explicit undefined must clear the prior form range');
      assert.ok(fields[field] === undefined, 'undated edit must not populate invalid dayjs values');
      assert.equal(fields.id, undated.id);
    }
  });

  test(`${component} still requires dates for manual sprint saves`, () => {
    const source = sourceFor(component);
    const field = 'period';
    let rules: string | undefined;
    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) && node.tagName.getText(source) === 'Form.Item') {
        const name = node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(source) === 'name');
        if (name && ts.isJsxAttribute(name) && name.initializer && ts.isStringLiteral(name.initializer) && name.initializer.text === field) {
          const attribute = node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(source) === 'rules');
          if (attribute && ts.isJsxAttribute(attribute) && attribute.initializer && ts.isJsxExpression(attribute.initializer)) rules = attribute.initializer.expression?.getText(source);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(rules, 'actual date Form.Item rules must exist');
    assert.ok(evaluate(rules).some((rule: any) => rule.required === true));
  });
  test(`${component} renders pending dates for undated and partial imported sprints`, () => {
    const period = columns(component).find((column: any) => column.key === 'period');
    for (const record of [undated, { ...undated, startDate: dated.startDate }, { ...undated, endDate: dated.endDate }]) {
      const html = renderToStaticMarkup(period.render(undefined, record));
      assert.match(html, /Fechas pendientes/);
      assert.doesNotMatch(html, /Invalid Date/);
    }
    const html = renderToStaticMarkup(period.render(undefined, dated));
    assert.match(html, /01\/10\/2026/);
    assert.match(html, /15\/10\/2026/);
    assert.doesNotMatch(html, /Fechas pendientes/);
  });
}
