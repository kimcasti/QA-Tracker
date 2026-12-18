import type { ProductGuide } from './guides';
import { automationConnectionsGuide } from './automationConnectionsGuide';
import { functionalitiesGuide } from './functionalitiesGuide';
import { jiraAccountGuide } from './jiraAccountGuide';
import { jiraProjectGuide } from './jiraProjectGuide';
import { modulesGuide } from './modulesGuide';
import { projectSetupGuide } from './projectSetupGuide';
import { proposalsGuide } from './proposalsGuide';
import { rolesGuide } from './rolesGuide';
import { sprintsGuide } from './sprintsGuide';
import { templatesGuide } from './templatesGuide';

/** Todas las guías de producto (la del calendario va aparte: depende del rol). */
export const ALL_PRODUCT_GUIDES: ProductGuide[] = [
  projectSetupGuide,
  sprintsGuide,
  jiraProjectGuide,
  rolesGuide,
  modulesGuide,
  templatesGuide,
  proposalsGuide,
  functionalitiesGuide,
  jiraAccountGuide,
  automationConnectionsGuide,
];
