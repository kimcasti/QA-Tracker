export const MAX_REQUIREMENTS = 50;
export const MAX_LINE_LENGTH = 1000;
export const MAX_RULES_TEXT_LENGTH = 12000;

export interface RequirementBlock {
  id: string;
  label: string;
  requirement: string;
  rules: string[];
}

export interface MergeResult {
  lines: string[];
  added: number;
  duplicates: number;
  overflow: number;
}

export interface RuleSuggestion {
  blockId: string;
  blockLabel: string;
  rule: string;
}

export function normalizeContextLine(text: string): string {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function lineKey(text: string): string {
  return normalizeContextLine(text).toLowerCase();
}

// Solo viñetas (-, *, •) o numeración (1. / 1)) seguidas de espacio; «•» puede ir pegado.
const LEADING_MARKER = /^\s*(?:[-*]\s+|•\s*|\d+[.)]\s+)/;

export function parseContextLines(text: string): string[] {
  return String(text ?? '')
    .split(/\r\n|\r|\n/)
    .map(line => normalizeContextLine(line.replace(LEADING_MARKER, '')))
    .filter(Boolean);
}

export function mergeContextLines(
  current: string[],
  incoming: string[],
  maxItems: number = Number.POSITIVE_INFINITY,
): MergeResult {
  const lines = [...current];
  const seen = new Set(current.map(lineKey));
  let added = 0;
  let duplicates = 0;
  let overflow = 0;
  for (const raw of incoming) {
    const line = normalizeContextLine(raw);
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    if (lines.length >= maxItems) {
      overflow += 1;
      continue;
    }
    seen.add(key);
    lines.push(line);
    added += 1;
  }
  return { lines, added, duplicates, overflow };
}

export const REQUIREMENT_BLOCKS: RequirementBlock[] = [
  {
    id: 'auth',
    label: 'Autenticación',
    requirement: 'Autenticación por correo y contraseña con control de acceso basado en roles',
    rules: [
      'Bloqueo por intentos fallidos: después de 5 intentos de inicio de sesión incorrectos, la cuenta se bloquea',
      'Registro de actividad: el sistema registra cada intento de inicio de sesión (exitoso o fallido)',
    ],
  },
  {
    id: 'password-recovery',
    label: 'Recuperar contraseña',
    requirement: 'Recuperación de contraseña mediante enlace seguro con tiempo de expiración',
    rules: [
      'Recuperación de contraseña: el enlace expira tras un tiempo definido y solo puede usarse una vez',
    ],
  },
  {
    id: 'sign-up',
    label: 'Registro de usuarios',
    requirement: 'Registro de usuarios con verificación de correo electrónico',
    rules: [
      'Verificación de correo electrónico: la cuenta se activa solo después de que el usuario confirme su correo mediante un enlace enviado por email',
    ],
  },
  {
    id: 'roles',
    label: 'Roles y permisos',
    requirement: 'Gestión de roles y permisos por módulo',
    rules: ['Permisos: cada usuario solo ve y modifica la información que su rol permite'],
  },
  {
    id: 'audit',
    label: 'Auditoría',
    requirement: 'Registro de auditoría de las acciones de los usuarios',
    rules: ['Auditoría: cada cambio guarda quién lo hizo, cuándo y qué valor cambió'],
  },
  {
    id: 'notifications',
    label: 'Notificaciones',
    requirement: 'Notificaciones por correo ante eventos clave del flujo',
    rules: [],
  },
  {
    id: 'search',
    label: 'Búsqueda y filtros',
    requirement: 'Búsqueda y filtros en los listados principales',
    rules: [],
  },
  {
    id: 'reports',
    label: 'Reportes',
    requirement: 'Dashboard y reportes con exportación de datos',
    rules: [],
  },
  {
    id: 'uploads',
    label: 'Carga de archivos',
    requirement: 'Carga de archivos con validación de tipo y tamaño',
    rules: ['Archivos: solo se aceptan los formatos permitidos y hasta el tamaño máximo definido'],
  },
  {
    id: 'responsive',
    label: 'Diseño responsive',
    requirement: 'Diseño responsive para escritorio, tableta y móvil',
    rules: [],
  },
];

export function isBlockActive(block: RequirementBlock, requirements: string[]): boolean {
  const key = lineKey(block.requirement);
  return requirements.some(item => lineKey(item) === key);
}

export interface GroupedRequirements {
  common: { blockId: string; blockLabel: string; text: string }[];
  specific: string[];
}

export function groupRequirements(requirements: string[]): GroupedRequirements {
  const common: GroupedRequirements['common'] = [];
  const specific: string[] = [];
  for (const text of requirements) {
    const key = lineKey(text);
    const block = REQUIREMENT_BLOCKS.find(item => lineKey(item.requirement) === key);
    if (block) common.push({ blockId: block.id, blockLabel: block.label, text });
    else specific.push(text);
  }
  return { common, specific };
}

const RULE_TITLE_MIN = 3;
const RULE_TITLE_MAX = 60;

export function splitRuleTitle(rule: string): { title: string | null; detail: string } {
  const full = String(rule ?? '');
  const index = full.indexOf(': ');
  if (index > 0) {
    const title = full.slice(0, index).trim();
    const detail = full.slice(index + 2).trim();
    if (
      title.length >= RULE_TITLE_MIN &&
      title.length <= RULE_TITLE_MAX &&
      !title.endsWith('.') &&
      !/[\r\n]/.test(title) &&
      detail
    ) {
      return { title, detail };
    }
  }
  return { title: null, detail: full };
}

export function toggleBlock(block: RequirementBlock, requirements: string[]): string[] {
  if (isBlockActive(block, requirements)) {
    const key = lineKey(block.requirement);
    return requirements.filter(item => lineKey(item) !== key);
  }
  return mergeContextLines(requirements, [block.requirement], MAX_REQUIREMENTS).lines;
}

export function pendingRuleSuggestions(requirements: string[], rules: string[]): RuleSuggestion[] {
  const existing = new Set(rules.map(lineKey));
  const result: RuleSuggestion[] = [];
  for (const block of REQUIREMENT_BLOCKS) {
    if (!isBlockActive(block, requirements)) continue;
    for (const rule of block.rules) {
      const key = lineKey(rule);
      if (existing.has(key)) continue;
      existing.add(key);
      result.push({ blockId: block.id, blockLabel: block.label, rule });
    }
  }
  return result;
}
