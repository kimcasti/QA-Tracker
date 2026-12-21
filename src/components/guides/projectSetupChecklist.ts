import { tr } from '../../i18n/format';

export type ProjectSetupItemKey = 'context' | 'sprints' | 'modules' | 'roles' | 'functionalities';

export interface ProjectSetupItem {
  key: ProjectSetupItemKey;
  label: string;
  description: string;
  required: boolean;
  done: boolean;
}

export interface ProjectSetupChecklist {
  items: ProjectSetupItem[];
  /** Todo lo obligatorio está hecho. */
  isSetupComplete: boolean;
  /** Obligatorios hechos y total de obligatorios. */
  progress: { done: number; total: number };
}

export interface ProjectSetupInput {
  hasContext: boolean;
  sprintCount: number;
  moduleCount: number;
  roleCount: number;
  functionalityCount: number;
}

/** `purpose` cuenta como contexto solo si tiene algo más que espacios. */
export function hasProjectContext(purpose: string | null | undefined): boolean {
  return Boolean(purpose && purpose.trim());
}

export function buildProjectSetupChecklist(input: ProjectSetupInput): ProjectSetupChecklist {
  const items: ProjectSetupItem[] = [
    {
      key: 'context',
      label: tr('settings.checklist.context.label'),
      description: tr('settings.checklist.context.description'),
      required: true,
      done: input.hasContext,
    },
    {
      key: 'sprints',
      label: tr('settings.checklist.sprints.label'),
      description: tr('settings.checklist.sprints.description'),
      required: true,
      done: input.sprintCount > 0,
    },
    {
      key: 'modules',
      label: tr('settings.checklist.modules.label'),
      description: tr('settings.checklist.modules.description'),
      required: true,
      done: input.moduleCount > 0,
    },
    {
      key: 'roles',
      label: tr('settings.checklist.roles.label'),
      description: tr('settings.checklist.roles.description'),
      required: false,
      done: input.roleCount > 0,
    },
    {
      key: 'functionalities',
      label: tr('settings.checklist.functionalities.label'),
      description: tr('settings.checklist.functionalities.description'),
      required: true,
      done: input.functionalityCount > 0,
    },
  ];
  const required = items.filter(item => item.required);
  const done = required.filter(item => item.done).length;
  return {
    items,
    isSetupComplete: done === required.length,
    progress: { done, total: required.length },
  };
}
