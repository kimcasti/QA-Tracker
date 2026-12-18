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
      label: 'Contexto del proyecto',
      description: 'Objetivo, requisitos y normas, en Acerca de.',
      required: true,
      done: input.hasContext,
    },
    {
      key: 'sprints',
      label: 'Sprints',
      description: 'Cada funcionalidad necesita uno.',
      required: true,
      done: input.sprintCount > 0,
    },
    {
      key: 'modules',
      label: 'Módulos',
      description: 'Agrupan las funcionalidades por parte del sistema.',
      required: true,
      done: input.moduleCount > 0,
    },
    {
      key: 'roles',
      label: 'Roles',
      description: 'Los tipos de usuario del sistema que pruebas.',
      required: false,
      done: input.roleCount > 0,
    },
    {
      key: 'functionalities',
      label: 'Funcionalidades',
      description: 'Registra al menos una para empezar con los casos de prueba.',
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
