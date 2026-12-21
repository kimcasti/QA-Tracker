import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mergedLocale } from './support/i18nFiles';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const componentUrl = new URL('../src/components/about/ProjectExternalContactsSection.tsx', import.meta.url);
test('external section labels non-login contacts, separates project/directory, and gates edit controls', async () => {
  assert.equal(existsSync(componentUrl), true, 'external project section must exist');
  const { ProjectExternalContactsSection } = await import(componentUrl.href);
  const props = { projectDocumentId: 'project-a', canManage: true,
    contacts: [{ documentId: 'owned', name: 'Cliente UAT', sourceProject: { documentId: 'project-a' } },
      { documentId: 'shared', name: 'Contacto compartido', sourceProject: null }],
    onAdd() {}, onEdit() {}, onDelete() {} };
  const editable = renderToStaticMarkup(React.createElement(ProjectExternalContactsSection, props));
  assert.match(editable, /aria-label="Participantes externos"/);
  assert.match(editable, /no da acceso al proyecto/);
  assert.match(editable, /Sin acceso/);
  assert.match(editable, /Del proyecto/);
  assert.match(editable, /Directorio de la organización/);
  assert.match(editable, /Agregar externo/);
  assert.match(editable, /Editar contacto Cliente UAT/);
  assert.doesNotMatch(editable, /Editar contacto Contacto compartido/);
  const readonly = renderToStaticMarkup(React.createElement(ProjectExternalContactsSection, { ...props, canManage: false }));
  assert.match(readonly, /Cliente UAT/);
  assert.match(editable, /Eliminar contacto Cliente UAT/);
  assert.doesNotMatch(editable, /Eliminar contacto Contacto compartido/);
  // Starts expanded: the toggle exposes aria-expanded="true" and the panel is not hidden.
  assert.match(editable, /aria-expanded="true"/);
  assert.doesNotMatch(editable, /aria-expanded="false"/);
  assert.match(editable, /aria-controls="([^"]+)"/);
  assert.match(editable, /<div id="[^"]+" class=/);
  assert.doesNotMatch(editable, /<div id="[^"]+" hidden=/);
  // Collapsing (hidden content, controls stay visible) is exercised in the browser script test-external-contact-recovery.
  assert.match(editable, /Participantes externos<\/span>/);
  assert.match(editable, /<span class="sr-only"> \(2\)<\/span>/);
  assert.match(editable, /aria-hidden="true" class="[^"]*bg-qa-accent-soft[^"]*">2<\/span>/);
  assert.doesNotMatch(readonly, /aria-label="(?:Agregar externo|Editar contacto|Eliminar contacto)/);
  assert.equal((readonly.match(/<button/g) || []).length, 1, 'Viewer retains the accessible disclosure button only');
});

test('About keeps authenticated members separate and mounts scoped external management', () => {
  const about = readFileSync(new URL('../src/components/AboutView.tsx', import.meta.url), 'utf8');
  assert.match(about, /t\('project\.about\.view\.members_with_account'\)/);
  assert.equal(mergedLocale('es')['project.about.view.members_with_account'], 'Miembros con cuenta');
  assert.match(about, /<ProjectExternalContacts/);
});
