import type { ParticipantDirectoryMember } from '../types/model';

export type ParticipantValueField = 'id' | 'fullName' | 'username';

export interface ParticipantOption {
  value: string;
  label: string;
  searchText: string;
  member?: ParticipantDirectoryMember;
  isManual?: boolean;
}

export interface ParticipantExtraOption {
  label: string;
  value: string;
}

export function getOptionValue(member: ParticipantDirectoryMember, valueField: ParticipantValueField) {
  if (valueField === 'fullName') return member.fullName;
  if (valueField === 'username') return member.username;
  return member.id;
}

export function normalizeParticipantKey(value: unknown) {
  return String(value ?? '').trim().toLocaleLowerCase();
}

/**
 * Trims values, drops empties, replaces each value by the `value` of the first option
 * with the same normalized key, and removes duplicates by key keeping the first
 * occurrence (and order). Pass higher-priority options first.
 */
export function canonicalizeParticipantValues(values: string[], options: ParticipantOption[]): string[] {
  const optionsByKey = new Map<string, string>();
  options.forEach(option => {
    const key = normalizeParticipantKey(option.value);
    if (key && !optionsByKey.has(key)) optionsByKey.set(key, option.value);
  });

  const seen = new Set<string>();
  const result: string[] = [];
  values.forEach(raw => {
    const trimmed = String(raw ?? '').trim();
    const key = normalizeParticipantKey(trimmed);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(optionsByKey.get(key) ?? trimmed);
  });
  return result;
}

/**
 * Builds select options without duplicated values.
 * Priority on collision: account member > external participant > manual option.
 * Among equals the first one wins; output keeps the input order of the survivors.
 */
export function buildParticipantOptions(
  members: ParticipantDirectoryMember[],
  valueField: ParticipantValueField,
  extraOptions: ParticipantExtraOption[] = [],
): ParticipantOption[] {
  const winners = new Map<string, { rank: number; index: number }>();
  const candidates: Array<{ key: string; rank: number; option: ParticipantOption }> = [];

  const consider = (rank: number, option: ParticipantOption) => {
    const key = normalizeParticipantKey(option.value);
    if (!key) return;
    const index = candidates.length;
    candidates.push({ key, rank, option });
    const current = winners.get(key);
    if (!current || rank < current.rank) winners.set(key, { rank, index });
  };

  members.forEach(member => {
    consider(member.isExternal ? 1 : 0, {
      value: String(getOptionValue(member, valueField) ?? ''),
      label: member.fullName,
      searchText: [member.fullName, member.displayName, member.realName, member.username]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
      member,
    });
  });

  extraOptions.forEach(option => {
    consider(2, {
      value: option.value,
      label: option.label,
      searchText: `${option.label} ${option.value}`.toLowerCase(),
      isManual: true,
    });
  });

  return candidates
    .filter((candidate, index) => winners.get(candidate.key)?.index === index)
    .map(candidate => candidate.option);
}
