/**
 * Tabla única de permisos por rol. Espeja las constantes de `api/src/utils/access.ts`:
 *
 *   ADMIN_ROLES       = owner, qa-lead
 *   PROJECT_WRITE_ROLES = owner, qa-lead, designer (crear y editar proyectos y sus cuentas de prueba)
 *   ENGINEERING_ROLES = owner, qa-lead, qa-engineer
 *   MANAGE_ROLES      = owner, qa-lead, qa-engineer, manager
 *   READ_ROLES        = todos (incluye viewer)
 *   COLLABORATOR_ROLES = developer, designer (acceso acotado a todos los proyectos de la organización:
 *                        contexto, minutas, cuentas de prueba, acceso, wireframes, canvas y calendario; el
 *                        designer además crea y edita proyectos; el resto responde 403)
 *
 * La API es la que decide de verdad; esto solo evita ofrecer acciones que devolverían 403.
 * Sin rol (espacio de trabajo cargando o sin membresía) o con un rol desconocido, todo es false.
 */
const ADMIN_ROLES = ['owner', 'qa-lead'];
const PROJECT_WRITE_ROLES = ['owner', 'qa-lead', 'designer'];
const ENGINEERING_ROLES = ['owner', 'qa-lead', 'qa-engineer'];
const MANAGE_ROLES = ['owner', 'qa-lead', 'qa-engineer', 'manager'];
export const COLLABORATOR_ROLES = ['developer', 'designer'];
const OBSERVATION_READ_ROLES = [...MANAGE_ROLES, 'viewer'];

/** GET /observation-summary: basta una membresía con rol de lectura; los colaboradores no lo son. */
export function canReadObservations(roleCodes: ReadonlyArray<string | null | undefined>): boolean {
  return roleCodes.some(role => OBSERVATION_READ_ROLES.includes(String(role || '')));
}

export interface AccessPermissions {
  /**
   * POST /projects y PUT /projects/:documentId (api/src/api/project/routes/project.ts, PROJECT_WRITE_ROLES).
   * El designer no puede enviar datos comerciales (la API responde 403) y no los recibe.
   */
  canEditProject: boolean;
  /** POST /projects/:documentId/archive y /unarchive (project.ts, ADMIN_ROLES). Los proyectos no se borran. */
  canArchiveProject: boolean;
  /** POST/PUT/DELETE /project-proposals (project-proposal.ts, ADMIN_ROLES). */
  canManageProposals: boolean;
  /** PUT /projects/:documentId/environment-accounts (project-environment-account.ts, PROJECT_WRITE_ROLES). */
  canManageEnvironmentAccounts: boolean;
  /** Ofrecer contratar o mejorar el plan (precios y contacto comercial): owner y qa-lead, nunca el designer. */
  canSeeUpgradeOffers: boolean;
  /**
   * POST .../environment-accounts/:id/reveal (project-environment-account.ts, ENVIRONMENT_ACCOUNT_REVEAL_ROLES):
   * MANAGE_ROLES, developer y designer. Las cuentas son compartidas; el viewer no ve contraseñas.
   */
  canRevealEnvironmentAccounts: boolean;
  /**
   * POST/PUT /test-runs (test-run.ts), /test-run-results (test-run-result.ts, batch-sync.ts),
   * /test-cycle-executions (test-cycle-execution.ts, persist.ts, batch-sync.ts) y la bitácora
   * exploratoria (test-run/routes/exploration.ts): todos ENGINEERING_ROLES.
   */
  canRunTests: boolean;
  /** DELETE /test-runs/:documentId (test-run.ts, ADMIN_ROLES). */
  canDeleteTestRuns: boolean;
  /** DELETE /observations/:documentId (observation.ts, ADMIN_ROLES). */
  canDeleteObservations: boolean;
  /**
   * Automatización: abrir/publicar ejecuciones, aprobar conexiones, catálogo y ejecutor.
   * `findAccessibleProject` llama a `ensureEngineeringProjectAccess` (automation-ingestion.ts, ENGINEERING_ROLES).
   */
  canManageAutomation: boolean;
  /** Notas de reunión: PUT/DELETE /meeting-notes (meeting-note.ts, MANAGE_ROLES). */
  canEditMeetingNotes: boolean;
  /** POST /meeting-notes (MEETING_NOTE_CREATE_ROLES): MANAGE_ROLES, developer y designer; no el viewer. */
  canCreateMeetingNotes: boolean;
  /**
   * Exportar consume el cupo de la organización: POST /plan-access/export y /export/consume.
   * El servicio (plan-access.ts) exige MANAGE_ROLES y responde 403 ROLE_NOT_ALLOWED al Viewer.
   */
  canExport: boolean;
  /**
   * IA: POST /ai/* y /plan-access/ai consumen el cupo mensual. El servicio (plan-access.ts) exige
   * MANAGE_ROLES y responde 403 ROLE_NOT_ALLOWED al Viewer.
   */
  canUseAiByRole: boolean;
  /** Rol de colaborador (developer o designer): navegación acotada y solo lectura salvo lo que se le concede aquí. */
  isCollaborator: boolean;
  /** POST de un wireframe nuevo y de bocetos: MANAGE_ROLES o designer. */
  canGenerateWireframes: boolean;
  /** POST de una revisión (`operation: 'revision'`) de un wireframe existente: MANAGE_ROLES o designer. */
  canUpdateWireframes: boolean;
  /** Botón de eliminar versiones de wireframes y bocetos: owner, qa-lead (como antes) o designer. La API admite además a MANAGE_ROLES. */
  canDeleteWireframes: boolean;
  /**
   * Botón de generar el brief: owner, qa-lead (como antes) o designer. Se guarda con saveProject o,
   * sin permiso para editar el proyecto, con PUT /projects/:documentId/wireframe-brief (hoy los tres lo tienen).
   */
  canGenerateWireframeBrief: boolean;
  /**
   * Guardar el sistema de diseño del proyecto con PUT /projects/:documentId/design-system
   * (WIREFRAME_CREATE_ROLES): solo el designer. La interfaz usa esta ruta únicamente si no puede editar
   * el proyecto; si puede, lo guarda con él. El developer solo lo ve.
   */
  canSaveDesignSystem: boolean;
  /**
   * Editar el contexto del proyecto (tipo de aplicación, objetivo, sistema de diseño, requisitos y normas):
   * owner, qa-lead y designer. Se guarda con saveProject; PUT /projects/:documentId/context (solo esas claves)
   * queda para quien no edite el proyecto entero.
   */
  canEditProjectContext: boolean;
  /** Crear eventos del calendario del proyecto: MANAGE_ROLES, developer y designer. */
  canCreateEvents: boolean;
  /** PUT/DELETE de eventos: MANAGE_ROLES. */
  canEditEvents: boolean;
  /** Crear eventos desde el calendario global (varios proyectos): MANAGE_ROLES. Developer y Designer solo consultan. */
  canCreateEventsFromGlobalCalendar: boolean;
}

export function getAccessPermissions(roleCode?: string | null): AccessPermissions {
  const role = String(roleCode || '');
  const isAdmin = ADMIN_ROLES.includes(role);
  const canWriteProject = PROJECT_WRITE_ROLES.includes(role);
  const isEngineering = ENGINEERING_ROLES.includes(role);
  const isManage = MANAGE_ROLES.includes(role);
  const isCollaborator = COLLABORATOR_ROLES.includes(role);

  return {
    canEditProject: canWriteProject,
    canArchiveProject: isAdmin,
    canManageProposals: isAdmin,
    canManageEnvironmentAccounts: canWriteProject,
    canSeeUpgradeOffers: isAdmin,
    canRevealEnvironmentAccounts: isManage || isCollaborator,
    canRunTests: isEngineering,
    canDeleteTestRuns: isAdmin,
    canDeleteObservations: isAdmin,
    canManageAutomation: isEngineering,
    canEditMeetingNotes: isManage,
    canCreateMeetingNotes: isManage || isCollaborator,
    canExport: isManage,
    canUseAiByRole: isManage,
    isCollaborator,
    canGenerateWireframes: isManage || role === 'designer',
    canUpdateWireframes: isManage || role === 'designer',
    canDeleteWireframes: isAdmin || role === 'designer',
    canGenerateWireframeBrief: isAdmin || role === 'designer',
    canSaveDesignSystem: role === 'designer',
    canEditProjectContext: isAdmin || role === 'designer',
    canCreateEvents: isManage || isCollaborator,
    canEditEvents: isManage,
    canCreateEventsFromGlobalCalendar: isManage,
  };
}
