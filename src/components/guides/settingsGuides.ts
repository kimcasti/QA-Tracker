import { hasSeenGuide, getBrowserGuideStorage, guideStorageKey, type GuideStorage, type ProductGuide } from './guides';
import { jiraProjectGuide } from './jiraProjectGuide';
import { modulesGuide } from './modulesGuide';
import { projectSetupGuide } from './projectSetupGuide';
import { proposalsGuide } from './proposalsGuide';
import { rolesGuide } from './rolesGuide';
import type { SettingsSectionKey } from './settingsSections';
import { sprintsGuide } from './sprintsGuide';
import { templatesGuide } from './templatesGuide';

const SECTION_GUIDES: Record<SettingsSectionKey, ProductGuide> = {
  sprints: sprintsGuide,
  integrations: jiraProjectGuide,
  roles: rolesGuide,
  modules: modulesGuide,
  templates: templatesGuide,
  proposal: proposalsGuide,
};

/** La guía de la sección de Configuración abierta. */
export function getSettingsSectionGuide(section: SettingsSectionKey): ProductGuide {
  return SECTION_GUIDES[section];
}

/**
 * Qué guía abrir sola al entrar a una sección de Configuración (o ninguna).
 * Primero los primeros pasos; la guía de la sección solo después de haberlos visto.
 * Siempre devuelve como mucho una: nunca se abren dos a la vez.
 */
export function pickAutoOpenGuide(options: {
  section: SettingsSectionKey;
  userId?: string | number | null;
  storage?: GuideStorage | null;
}): ProductGuide | null {
  const { userId } = options;
  if (userId === undefined || userId === null || userId === '') return null;
  const storage = options.storage === undefined ? getBrowserGuideStorage() : options.storage;
  if (!hasSeenGuide(storage, guideStorageKey(projectSetupGuide, userId))) return projectSetupGuide;
  const sectionGuide = getSettingsSectionGuide(options.section);
  if (!hasSeenGuide(storage, guideStorageKey(sectionGuide, userId))) return sectionGuide;
  return null;
}
