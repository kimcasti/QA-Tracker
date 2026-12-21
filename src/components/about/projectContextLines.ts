import { tr } from '../../i18n/format';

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

// Los textos de los bloques se guardan en el proyecto como líneas normales (son datos de la
// persona usuaria). Se insertan en el idioma activo, pero al reconocerlos se aceptan los dos
// idiomas, para que las líneas ya guardadas en español sigan agrupándose como bloque común.
const BLOCK_SPECS: ReadonlyArray<{ id: string; rules: number }> = [
  { id: 'auth', rules: 2 },
  { id: 'password-recovery', rules: 1 },
  { id: 'sign-up', rules: 1 },
  { id: 'roles', rules: 1 },
  { id: 'audit', rules: 1 },
  { id: 'notifications', rules: 0 },
  { id: 'search', rules: 0 },
  { id: 'reports', rules: 0 },
  { id: 'uploads', rules: 1 },
  { id: 'responsive', rules: 0 },
];

const BLOCK_LANGUAGES = ['es', 'en'] as const;

function blockText(id: string, suffix: string, lng?: string): string {
  return tr(`project.context_blocks.${id}.${suffix}`, lng ? { lng } : undefined);
}

/** Claves de comparación de un texto de bloque en todos los idiomas disponibles. */
function blockKeys(id: string, suffix: string): Set<string> {
  return new Set(BLOCK_LANGUAGES.map(lng => lineKey(blockText(id, suffix, lng))));
}

export const REQUIREMENT_BLOCKS: RequirementBlock[] = BLOCK_SPECS.map(spec => ({
  id: spec.id,
  get label() {
    return blockText(spec.id, 'label');
  },
  get requirement() {
    return blockText(spec.id, 'requirement');
  },
  get rules() {
    return Array.from({ length: spec.rules }, (_, index) => blockText(spec.id, `rule_${index + 1}`));
  },
}));

export function isBlockActive(block: RequirementBlock, requirements: string[]): boolean {
  const keys = blockKeys(block.id, 'requirement');
  return requirements.some(item => keys.has(lineKey(item)));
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
    const block = REQUIREMENT_BLOCKS.find(item => blockKeys(item.id, 'requirement').has(key));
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
    const keys = blockKeys(block.id, 'requirement');
    return requirements.filter(item => !keys.has(lineKey(item)));
  }
  return mergeContextLines(requirements, [block.requirement], MAX_REQUIREMENTS).lines;
}

export function pendingRuleSuggestions(requirements: string[], rules: string[]): RuleSuggestion[] {
  const existing = new Set(rules.map(lineKey));
  const result: RuleSuggestion[] = [];
  for (const block of REQUIREMENT_BLOCKS) {
    if (!isBlockActive(block, requirements)) continue;
    block.rules.forEach((rule, index) => {
      const keys = blockKeys(block.id, `rule_${index + 1}`);
      if ([...keys].some(key => existing.has(key))) return;
      keys.forEach(key => existing.add(key));
      result.push({ blockId: block.id, blockLabel: block.label, rule });
    });
  }
  return result;
}
