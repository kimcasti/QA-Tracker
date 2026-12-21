import type { ApplicationType, Project } from '../../types';
import { parseDesignSystem } from '../../services/designSystem';
import { tr } from '../../i18n/format';

export const APPLICATION_TYPE_OPTIONS: ReadonlyArray<{ value: ApplicationType; label: string }> = [
  { value: 'web', get label() { return tr('project.about.app_type.web'); } },
  { value: 'mobile', get label() { return tr('project.about.app_type.mobile'); } },
  { value: 'web_mobile', get label() { return tr('project.about.app_type.web_mobile'); } },
  { value: 'api', get label() { return tr('project.about.app_type.api'); } },
  { value: 'desktop', get label() { return tr('project.about.app_type.desktop'); } },
];

export function isApplicationType(value: unknown): value is ApplicationType {
  return typeof value === 'string' && APPLICATION_TYPE_OPTIONS.some(option => option.value === value);
}

export function applicationTypeLabel(value: unknown): string {
  return APPLICATION_TYPE_OPTIONS.find(option => option.value === value)?.label ?? '';
}

type ContextSource = Pick<
  Project,
  'name' | 'description' | 'purpose' | 'coreRequirements' | 'businessRules' | 'applicationType' | 'designSystem'
>;

const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** FNV-1a de 32 bits, en hexadecimal de 8 caracteres. No es criptografía. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Huella determinista del contexto con el que la IA genera el análisis y el brief. */
export function projectContextFingerprint(project: ContextSource): string {
  const requirements = Array.isArray(project.coreRequirements)
    ? project.coreRequirements.map(clean).filter(Boolean)
    : [];
  // Matriz con orden fijo: no depende del orden de claves de ningún objeto.
  const fields: unknown[] = [
    clean(project.name),
    clean(project.description),
    clean(project.purpose),
    requirements,
    clean(project.businessRules),
    clean(project.applicationType),
  ];
  // La librería entra solo si existe: la huella de un proyecto sin librería no cambia.
  const designSystem = parseDesignSystem(project.designSystem);
  if (designSystem) fields.push([designSystem.library, designSystem.version ?? '', designSystem.customLibrary ?? '']);
  const canonical = JSON.stringify(fields);
  return fnv1a(canonical);
}

/** `true` solo si hay huella guardada y difiere de la del contexto actual. */
export function isAiOutputStale(savedHash: string | undefined | null, project: ContextSource): boolean {
  const saved = clean(savedHash);
  return saved !== '' && saved !== projectContextFingerprint(project);
}
