import type { Module, Role, Sprint } from '../../../types';
import { sprintStatusFromApi, sprintStatusToApi } from '../../shared/services/enumMappers';
import {
  deleteDocument,
  listDocuments,
  relation,
  nullifyUndefined,
  upsertDocument,
} from '../../shared/services/strapi';
import { findProjectContext } from '../../workspace/services/workspaceService';
import type { ProjectModuleDto, ProjectRoleDto, SprintDto } from '../types/api';

function requireProjectId(projectId?: string) {
  if (!projectId) {
    throw new Error('A projectId is required for project settings.');
  }

  return projectId;
}

function mapModule(document: ProjectModuleDto): Module {
  return {
    id: document.documentId,
    projectId: document.project?.key || '',
    name: document.name,
    description: document.description || '',
  };
}

function mapRole(document: ProjectRoleDto): Role {
  return {
    id: document.documentId,
    projectId: document.project?.key || '',
    name: document.name,
    description: document.description || '',
  };
}

function mapSprint(document: SprintDto): Sprint {
  return {
    id: document.documentId,
    projectId: document.project?.key || '',
    name: document.name,
    startDate: document.startDate || '',
    endDate: document.endDate || '',
    status: sprintStatusFromApi(document.status),
    objective: document.objective || '',
  };
}

export async function getModules(projectId?: string) {
  const resolvedProjectId = projectId ? requireProjectId(projectId) : null;
  const context = resolvedProjectId ? await findProjectContext(resolvedProjectId) : null;
  const documents = await listDocuments<ProjectModuleDto>('/api/project-modules', {
    'populate[project][fields][0]': 'key',
    ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
  });

  return documents.map(mapModule);
}

export async function saveModule(module: Module) {
  const context = await findProjectContext(requireProjectId(module.projectId));
  if (!context) {
    throw new Error(`Project ${module.projectId} is not available in the workspace.`);
  }

  const existingDocuments = module.id
    ? await listDocuments<ProjectModuleDto>('/api/project-modules', {
        'filters[project][documentId][$eq]': context.documentId,
        'filters[documentId][$eq]': module.id,
        'pagination[pageSize]': 1,
      }, {
        paginateAll: false,
      })
    : [];
  const documentId = existingDocuments[0]?.documentId || null;

  const saved = await upsertDocument<ProjectModuleDto>('/api/project-modules', documentId, {
    name: module.name,
    description: module.description,
    organization: relation(context.organizationDocumentId),
    project: relation(context.documentId),
  });

  return mapModule(saved);
}

export async function removeModule(id: string) {
  await deleteDocument('/api/project-modules', id);
}

export async function getRoles(projectId?: string) {
  const resolvedProjectId = projectId ? requireProjectId(projectId) : null;
  const context = resolvedProjectId ? await findProjectContext(resolvedProjectId) : null;
  const documents = await listDocuments<ProjectRoleDto>('/api/project-persona-roles', {
    'populate[project][fields][0]': 'key',
    ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
  });

  return documents.map(mapRole);
}

export async function saveRole(role: Role) {
  const context = await findProjectContext(requireProjectId(role.projectId));
  if (!context) {
    throw new Error(`Project ${role.projectId} is not available in the workspace.`);
  }

  const existingDocuments = role.id
    ? await listDocuments<ProjectRoleDto>('/api/project-persona-roles', {
        'filters[project][documentId][$eq]': context.documentId,
        'filters[documentId][$eq]': role.id,
        'pagination[pageSize]': 1,
      }, {
        paginateAll: false,
      })
    : [];
  const documentId = existingDocuments[0]?.documentId || null;

  const saved = await upsertDocument<ProjectRoleDto>(
    '/api/project-persona-roles',
    documentId,
    {
      ...nullifyUndefined({ name: role.name, description: role.description }),
      organization: relation(context.organizationDocumentId),
      project: relation(context.documentId),
    },
  );

  return mapRole(saved);
}

export async function removeRole(id: string) {
  await deleteDocument('/api/project-persona-roles', id);
}

export async function getSprints(projectId?: string) {
  const resolvedProjectId = projectId ? requireProjectId(projectId) : null;
  const context = resolvedProjectId ? await findProjectContext(resolvedProjectId) : null;
  const documents = await listDocuments<SprintDto>('/api/sprints', {
    'populate[project][fields][0]': 'key',
    ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
  });

  return documents.map(mapSprint);
}

export async function saveSprint(sprint: Sprint) {
  const context = await findProjectContext(requireProjectId(sprint.projectId));
  if (!context) {
    throw new Error(`Project ${sprint.projectId} is not available in the workspace.`);
  }

  const existingDocuments = sprint.id
    ? await listDocuments<SprintDto>('/api/sprints', {
        'filters[project][documentId][$eq]': context.documentId,
        'filters[documentId][$eq]': sprint.id,
        'pagination[pageSize]': 1,
      }, {
        paginateAll: false,
      })
    : [];
  const documentId = existingDocuments[0]?.documentId || null;

  const saved = await upsertDocument<SprintDto>('/api/sprints', documentId, {
    ...nullifyUndefined({
      name: sprint.name,
      status: sprintStatusToApi(sprint.status),
      objective: sprint.objective,
    }),
    ...(sprint.startDate ? { startDate: sprint.startDate } : {}),
    ...(sprint.endDate ? { endDate: sprint.endDate } : {}),
    organization: relation(context.organizationDocumentId),
    project: relation(context.documentId),
  });

  return mapSprint(saved);
}

export async function removeSprint(id: string) {
  await deleteDocument('/api/sprints', id);
}
