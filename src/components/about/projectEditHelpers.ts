import type { ProjectContextFields } from '../../modules/projects/services/projectsService';
import { designSystemFromDraft, type DesignSystemDraft } from '../../services/designSystem';
import { normalizeContextLine } from './projectContextLines';
import { isApplicationType } from './projectAiContext';

export function splitBusinessRules(value?: string) {
  return (value || '')
    .split('\n')
    .map(item => item.trim())
    .filter(Boolean);
}

/**
 * Campos del contexto a partir de los valores del formulario de edición. Es lo único que envía el
 * modo «solo contexto» (PUT /projects/:documentId/context): nunca nombre, fechas ni datos comerciales.
 */
export function buildProjectContextFields(values: Record<string, unknown>): ProjectContextFields {
  const lines = (value: unknown) =>
    (Array.isArray(value) ? value : [])
      .map(item => normalizeContextLine(item as string))
      .filter(Boolean);

  return {
    applicationType: isApplicationType(values.applicationType) ? values.applicationType : null,
    designSystem: values.designSystem
      ? designSystemFromDraft(values.designSystem as DesignSystemDraft)
      : null,
    purpose: String(values.purpose || '').trim(),
    coreRequirements: lines(values.coreRequirements),
    businessRules: lines(values.businessRules).join('\n'),
  };
}

export function getInitials(value: string) {
  return value
    .split(' ')
    .map(part => part.trim())
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('');
}
