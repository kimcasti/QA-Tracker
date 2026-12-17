/**
 * El formulario de un evento se abre en solo lectura (sin guardar ni eliminar) cuando falta el permiso
 * de la acción: editar un evento existente exige `canEditEvents`; crear uno nuevo, `canCreateEvents`.
 * Para los roles anteriores ambos permisos equivalen a «no ser Viewer» (ni estar en un archivado).
 */
export function isEventModalReadOnly(input: {
  editing: boolean;
  canCreateEvents: boolean;
  canEditEvents: boolean;
}): boolean {
  return input.editing ? !input.canEditEvents : !input.canCreateEvents;
}

/** Aviso bajo el título del calendario: `viewer` (solo lectura), `create-only` (colaborador) o ninguno. */
export function getCalendarAccessNote(input: {
  isViewer: boolean;
  canCreateEvents: boolean;
  canEditEvents: boolean;
}): 'viewer' | 'create-only' | null {
  if (input.isViewer && !input.canCreateEvents) return 'viewer';
  if (input.canCreateEvents && !input.canEditEvents) return 'create-only';
  return null;
}
