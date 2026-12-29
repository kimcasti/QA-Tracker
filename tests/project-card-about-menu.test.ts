import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localeFiles } from './support/i18nFiles';
import { buildProjectCardMenuItems } from '../src/modules/projects/utils/projectCardMenu';
import { getAccessPermissions } from '../src/modules/workspace/utils/accessPermissions';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

const keys = (options: Partial<Parameters<typeof buildProjectCardMenuItems>[0]>) =>
  buildProjectCardMenuItems({
    t: key => key,
    canViewAbout: true,
    canEditProject: true,
    canArchiveProject: true,
    isArchived: false,
    ...options,
  }).map(item => item?.key);

test('«Acerca del proyecto» tiene su texto en es y en', () => {
  assert.equal(localeFiles('es').admin['admin.projects.menuAbout'], 'Acerca del proyecto');
  assert.equal(localeFiles('en').admin['admin.projects.menuAbout'], 'About the project');
});

test('el menú de la tarjeta ofrece «Acerca de» entre abrir y editar, también sin permisos y archivado', () => {
  assert.deepEqual(keys({}), ['open', 'about', 'edit', 'archive']);
  assert.deepEqual(keys({ canEditProject: false, canArchiveProject: false }), ['open', 'about']);
  assert.deepEqual(keys({ isArchived: true }), ['open', 'about', 'unarchive']);
  assert.deepEqual(keys({ canViewAbout: false }), ['open', 'edit', 'archive']);
});

test('el menú del Designer ofrece «Editar» pero no archivar ni restaurar; el del Developer, ninguno', () => {
  const designer = getAccessPermissions('designer');
  assert.deepEqual(keys(designer), ['open', 'about', 'edit']);
  assert.deepEqual(keys({ ...designer, isArchived: true }), ['open', 'about']);
  assert.deepEqual(keys(getAccessPermissions('developer')), ['open', 'about']);
});

test('elegir «Acerca de» navega a la vista about sin abrir además el proyecto', () => {
  const management = read('components/ProjectManagement.tsx');
  assert.match(management, /canViewAbout: Boolean\(onViewAbout\)/);
  assert.match(
    management,
    /info\.domEvent\.stopPropagation\(\);\s+if \(info\.key === 'about' && onViewAbout\) \{\s+onViewAbout\(project\);\s+return;/,
  );
  const app = read('App.tsx');
  assert.match(app, /const handleViewProjectAbout = [^\n]+\s+selectProject\(project\);\s+navigate\(routeForProjectWorkspace\(project\.id, 'about'\)\);/);
  assert.match(app, /getEntryWorkspaceView\(activeRoleCode\) !== 'about' \? handleViewProjectAbout : undefined/);
});
