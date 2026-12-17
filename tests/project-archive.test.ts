import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ProjectStatus, type Project } from '../src/types';
import {
  ARCHIVED_PROJECTS_FILTER,
  ARCHIVE_COPY,
  filterProjectList,
  formatArchivedDate,
  getActiveProjects,
  getArchivedProjects,
  getPortfolioMetrics,
  isProjectArchived,
  isProjectQuotaError,
  readArchiveFields,
} from '../src/modules/projects/utils/projectArchive';

function project(id: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    name: `Proyecto ${id}`,
    description: '',
    version: 'v1',
    status: ProjectStatus.ACTIVE,
    createdAt: '2026-01-01',
    teamMembers: [],
    archivedAt: null,
    ...overrides,
  };
}

const projects = [
  project('A', { teamMembers: ['ana', 'luis'] }),
  project('B', { status: ProjectStatus.PAUSED, teamMembers: ['ana'] }),
  project('C', { status: ProjectStatus.COMPLETED }),
  project('D', { archivedAt: '2026-12-10T15:00:00.000Z', archivedByName: 'Marta', teamMembers: ['zoe'] }),
  project('E', { status: ProjectStatus.PAUSED, archivedAt: '2026-12-11T09:00:00.000Z' }),
];

const ids = (list: Project[]) => list.map(item => item.id);

test('Todos, Activos, Pausados y Completados no muestran archivados', () => {
  assert.deepEqual(ids(filterProjectList(projects, { search: '', filter: 'ALL' })), ['A', 'B', 'C']);
  assert.deepEqual(ids(filterProjectList(projects, { search: '', filter: ProjectStatus.ACTIVE })), ['A']);
  assert.deepEqual(ids(filterProjectList(projects, { search: '', filter: ProjectStatus.PAUSED })), ['B']);
  assert.deepEqual(ids(filterProjectList(projects, { search: '', filter: ProjectStatus.COMPLETED })), ['C']);
});

test('el filtro Archivados muestra solo los archivados, sea cual sea su estado', () => {
  assert.deepEqual(
    ids(filterProjectList(projects, { search: '', filter: ARCHIVED_PROJECTS_FILTER })),
    ['D', 'E'],
  );
  assert.deepEqual(
    ids(filterProjectList(projects, { search: 'proyecto e', filter: ARCHIVED_PROJECTS_FILTER })),
    ['E'],
  );
  assert.deepEqual(ids(filterProjectList(projects, { search: 'proyecto d', filter: 'ALL' })), []);
});

test('sin archivados, el filtro Archivados queda vacío', () => {
  const noneArchived = projects.filter(item => !item.archivedAt);
  assert.deepEqual(filterProjectList(noneArchived, { search: '', filter: ARCHIVED_PROJECTS_FILTER }), []);
});

test('los contadores de la cabecera no cuentan los archivados', () => {
  assert.deepEqual(getPortfolioMetrics(projects), { totalProjects: 3, activeProjects: 1, distinctMembers: 2 });
  assert.deepEqual(getPortfolioMetrics([]), { totalProjects: 0, activeProjects: 0, distinctMembers: 0 });
  assert.deepEqual(ids(getActiveProjects(projects)), ['A', 'B', 'C']);
  assert.deepEqual(ids(getArchivedProjects(projects)), ['D', 'E']);
});

test('una API antigua no manda los campos: se lee como no archivado', () => {
  assert.deepEqual(readArchiveFields({}), { archivedAt: null, archivedByName: null });
  assert.deepEqual(readArchiveFields({ archivedAt: null, archivedByName: null }), { archivedAt: null, archivedByName: null });
  assert.deepEqual(readArchiveFields({ archivedAt: '', archivedByName: '  ' }), { archivedAt: null, archivedByName: null });
  assert.deepEqual(readArchiveFields({ archivedAt: 7 as unknown as string }), { archivedAt: null, archivedByName: null });
  assert.deepEqual(
    readArchiveFields({ archivedAt: '2026-12-10T15:00:00.000Z', archivedByName: 'Marta' }),
    { archivedAt: '2026-12-10T15:00:00.000Z', archivedByName: 'Marta' },
  );
  assert.equal(isProjectArchived({}), false);
  assert.equal(isProjectArchived(undefined), false);
  assert.equal(isProjectArchived({ archivedAt: '2026-12-10T15:00:00.000Z' }), true);
});

test('la fecha de archivado sale como dd/mm/aaaa', () => {
  assert.equal(formatArchivedDate('2026-12-10T15:00:00'), '10/12/2026');
  assert.equal(formatArchivedDate(null), null);
  assert.equal(formatArchivedDate('no es una fecha'), null);
});

test('recuperar sin cupo se reconoce por el código de límite de plan', () => {
  assert.equal(isProjectQuotaError({ status: 403, code: 'PLAN_LIMIT_REACHED' }, false), true);
  assert.equal(isProjectQuotaError({ status: 403 }, true), true);
  assert.equal(isProjectQuotaError({ status: 403 }, false), false);
  assert.equal(isProjectQuotaError({ status: 403, code: 'ROLE_NOT_ALLOWED' }, true), false);
  assert.equal(isProjectQuotaError({ status: 409, code: 'PROJECT_HAS_RUNNING_JOB' }, true), false);
});

test('los textos de archivar y recuperar son los acordados', () => {
  assert.equal(ARCHIVE_COPY.filterLabel, 'Archivados');
  assert.equal(ARCHIVE_COPY.emptyArchived, 'No hay proyectos archivados.');
  assert.equal(ARCHIVE_COPY.archiveAction, 'Archivar proyecto');
  assert.equal(ARCHIVE_COPY.unarchiveAction, 'Recuperar proyecto');
  assert.equal(ARCHIVE_COPY.archiveOk, 'Archivar');
  assert.equal(ARCHIVE_COPY.archiveConfirmTitle('Reservas'), '¿Archivar Reservas?');
  assert.equal(
    ARCHIVE_COPY.archiveConfirmBody,
    'Dejará de aparecer en la lista y quedará en solo lectura para todo el equipo. No se borra nada y puedes recuperarlo cuando quieras. El widget de observaciones, los enlaces de UAT y las automatizaciones de este proyecto dejarán de recibir datos.',
  );
  assert.equal(ARCHIVE_COPY.archivedSuccess, 'Proyecto archivado. Lo encuentras en el filtro «Archivados».');
  assert.equal(ARCHIVE_COPY.unarchivedSuccess, 'Proyecto recuperado.');
  assert.equal(ARCHIVE_COPY.tagTooltip('10/12/2026', 'Marta'), 'Archivado el 10/12/2026 por Marta');
  assert.equal(ARCHIVE_COPY.tagTooltip('10/12/2026'), 'Archivado el 10/12/2026');
});

test('la lista y el menú de proyectos usan los textos y no ofrecen borrar', () => {
  const source = readFileSync(new URL('../src/components/ProjectManagement.tsx', import.meta.url), 'utf8');
  assert.match(source, /ARCHIVE_COPY\.archiveConfirmTitle\(project\.name\)/);
  assert.match(source, /ARCHIVE_COPY\.archiveConfirmBody/);
  assert.match(source, /ARCHIVED_PROJECTS_FILTER/);
  assert.match(source, /canArchiveProject/);
  // El diálogo de archivar no es destructivo: sin botón rojo.
  const confirmBlock = source.slice(source.indexOf('const confirmArchiveProject'), source.indexOf('const renameOrganizationMutation'));
  assert.doesNotMatch(confirmBlock, /okButtonProps/);
  assert.doesNotMatch(source, /canDeleteProject|removeProject/);
});

test('el banner de proyecto archivado tiene su texto en es y en', () => {
  const es = JSON.parse(readFileSync(new URL('../src/i18n/locales/es.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../src/i18n/locales/en.json', import.meta.url), 'utf8'));
  assert.equal(
    es['project.archived.banner'],
    'Este proyecto está archivado desde el {{date}}. Solo se puede consultar.',
  );
  assert.equal(es['project.archived.restore'], 'Recuperar proyecto');
  for (const key of ['banner', 'banner_no_date', 'restore', 'go_to_projects']) {
    assert.ok(en[`project.archived.${key}`], key);
  }
});
