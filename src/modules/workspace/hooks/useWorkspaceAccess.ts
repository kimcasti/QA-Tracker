import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { isProjectArchived } from '../../projects/utils/projectArchive';
import { getAccessPermissions } from '../utils/accessPermissions';
import { applyArchivedProjectAccess, getRoutedProjectKey } from '../utils/archivedProjectAccess';
import { useWorkspace } from './useWorkspace';

export function useWorkspaceAccess() {
  const workspaceQuery = useWorkspace();
  // El proyecto abierto sale de la ruta `/projects/:clave/...`; en la lista de proyectos no hay ninguno.
  const routedProjectKey = getRoutedProjectKey(useLocation().pathname);

  return useMemo(() => {
    const activeMembership = workspaceQuery.data?.memberships?.[0];
    const projectQuota = workspaceQuery.data?.projectQuota;
    const isSuperAdmin = Boolean(workspaceQuery.data?.user?.isSuperAdmin);
    const activeRoleCode = activeMembership?.role?.code || '';
    const activeRoleName =
      activeMembership?.role?.name ||
      ({
        owner: 'Owner',
        'qa-lead': 'QA Lead',
        'qa-engineer': 'QA Engineer',
        viewer: 'Viewer',
        manager: 'Manager',
        developer: 'Developer',
        designer: 'Designer',
      }[activeRoleCode] ?? '');
    const isOwner = activeRoleCode === 'owner';
    const isQaLead = activeRoleCode === 'qa-lead';
    const isManager = activeRoleCode === 'manager';
    const isRoleViewer = activeRoleCode === 'viewer';
    const canManageOrganization = isOwner;
    const canManageCycleConfig = isOwner || isQaLead;
    const canAccessSettings = canManageCycleConfig;
    const permissions = getAccessPermissions(activeRoleCode);
    // Developer y Designer se tratan como solo lectura: todo `!isViewer` existente los excluye.
    const isReadOnlyRole = isRoleViewer || permissions.isCollaborator;
    const canMutateWorkspace = Boolean(activeRoleCode) && !isReadOnlyRole;
    const canCreateProjectsByRole = projectQuota?.allowedByRole ?? permissions.canEditProject;
    const hasReachedProjectLimit = projectQuota?.limitReached ?? false;
    const canCreateProjects = projectQuota?.canCreate ?? canCreateProjectsByRole;
    // Lo que el plan permite, sin mirar el rol: sirve para decidir si se ofrece «mejorar el plan».
    const canUseAiByPlan = projectQuota?.aiUsage?.canUse ?? Boolean(projectQuota?.features?.ai);
    const canUseExportsByPlan = projectQuota?.exportUsage?.canUse ?? Boolean(projectQuota?.features?.exports);
    // Plan Y rol: lo que realmente se puede ejecutar.
    const canUseAi = canUseAiByPlan && permissions.canUseAiByRole;
    const canUseExports = canUseExportsByPlan && permissions.canExport;
    const canUseAdvancedReports =
      Boolean(projectQuota?.reports?.qaProgress) || Boolean(projectQuota?.reports?.executiveProjectStatus);

    // Un proyecto archivado es de solo lectura para todos: dentro de él los permisos del proyecto
    // se calculan como los de un Viewer (ver `applyArchivedProjectAccess`). Fuera de él, nada cambia.
    const openedProject = routedProjectKey
      ? workspaceQuery.data?.projects?.find(project => project.id === routedProjectKey)
      : undefined;
    const isArchivedProject = isProjectArchived(openedProject);
    const baseAccess = {
      isViewer: isReadOnlyRole,
      canManageCycleConfig,
      canAccessSettings,
      canMutateWorkspace,
      canUseAi,
      ...permissions,
    };
    const projectAccess = isArchivedProject ? applyArchivedProjectAccess(baseAccess) : baseAccess;

    return {
      ...workspaceQuery,
      activeMembership,
      projectQuota,
      isSuperAdmin,
      activeRoleCode,
      activeRoleName,
      isOwner,
      isQaLead,
      isManager,
      canManageOrganization,
      canAccessSuperAdmin: isSuperAdmin,
      canCreateProjectsByRole,
      hasReachedProjectLimit,
      canCreateProjects,
      ...projectAccess,
      isArchivedProject,
      canUseAiByPlan,
      canUseExportsByPlan,
      canUseExports,
      canUseAdvancedReports,
    };
  }, [workspaceQuery, routedProjectKey]);
}
