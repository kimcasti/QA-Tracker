import type { WireframeVersion } from '../../services/stitchService';
import { localeFor, tr } from '../../i18n/format';

/** Campos de «Análisis» y «Brief» que se vacían al eliminarlos (el servicio de proyectos los guarda como cadena vacía). */
export type AiOutputKind = 'analysis' | 'brief';

export function buildClearedAiOutput(kind: AiOutputKind) {
  return kind === 'analysis'
    ? { aiProjectInsights: '', aiProjectInsightsContextHash: '' }
    : { aiWireframeBrief: '', aiWireframeBriefContextHash: '' };
}

/** Quita una versión de la lista (ordenada de la más reciente a la más antigua). */
export function removeVersionById<T extends { id: string }>(versions: T[], id: string): T[] {
  return versions.filter(version => version.id !== id);
}

/** Versión que queda seleccionada tras borrar: la más reciente que sigue existiendo, o ninguna. */
export function nextVersionAfterDelete<T extends { id: string }>(versions: T[], deletedId: string): T | null {
  return removeVersionById(versions, deletedId)[0] ?? null;
}

export type StitchDeleteState = { allowed: boolean; reason?: string };

/** Solo se borran versiones de Stitch terminadas: completadas o con error. */
export function getStitchDeleteState(status: WireframeVersion['status']): StitchDeleteState {
  if (status === 'completed' || status === 'error') return { allowed: true };
  if (status === 'generating') return { allowed: false, reason: tr('project.about.delete_blocked.generating') };
  if (status === 'partial') return { allowed: false, reason: tr('project.about.delete_blocked.partial') };
  return { allowed: false, reason: tr('project.about.delete_blocked.unconfirmed') };
}

export function formatVersionDate(iso: string) {
  return new Date(iso).toLocaleString(localeFor('es'));
}
