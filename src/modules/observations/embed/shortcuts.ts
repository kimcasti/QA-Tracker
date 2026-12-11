/** Atajos en lenguaje claro por perfil: clasifican la observación y proponen un texto inicial. */
import type { ObservationLang, ObservationProfile, ObservationShortcut } from './types';

export const SHORTCUT_ID_PATTERN = /^[a-z0-9_-]{1,40}$/;

type Localized = Record<ObservationLang, ObservationShortcut>;

const general: Localized[] = [
  {
    es: { id: 'lost', label: 'Me perdí', starter: 'Me perdí en esta pantalla. Estaba intentando…' },
    en: { id: 'lost', label: 'I got lost', starter: 'I got lost on this screen. I was trying to…' },
  },
  {
    es: { id: 'not_found', label: 'No encuentro lo que busco', starter: 'Estaba buscando … y no lo encontré.' },
    en: { id: 'not_found', label: "I can't find what I need", starter: "I was looking for … and couldn't find it." },
  },
  {
    es: { id: 'confusing', label: 'No entiendo esta pantalla', starter: 'No entiendo … en esta pantalla.' },
    en: { id: 'confusing', label: "I don't understand this screen", starter: "I don't understand … on this screen." },
  },
  {
    es: { id: 'error', label: 'Algo no funciona', starter: 'Intenté … y no funcionó.' },
    en: { id: 'error', label: "Something doesn't work", starter: "I tried to … and it didn't work." },
  },
  {
    es: { id: 'visual', label: 'Se ve mal o no se lee bien', starter: 'Se ve mal o no se lee bien: …' },
    en: { id: 'visual', label: 'It looks wrong or is hard to read', starter: 'It looks wrong or is hard to read: …' },
  },
  {
    es: { id: 'idea', label: 'Tengo una sugerencia', starter: 'Sería más fácil si…' },
    en: { id: 'idea', label: 'I have a suggestion', starter: 'It would be easier if…' },
  },
];

const enfermeria: Localized[] = [
  {
    es: {
      id: 'not_found',
      label: 'No encuentro al paciente o el dato que necesito',
      starter: 'Estaba buscando … y no lo encontré.',
    },
    en: {
      id: 'not_found',
      label: "I can't find the patient or the data I need",
      starter: "I was looking for … and couldn't find it.",
    },
  },
  {
    es: { id: 'too_many_steps', label: 'Son demasiados pasos', starter: 'Para hacer … tuve que dar demasiados pasos: …' },
    en: { id: 'too_many_steps', label: 'There are too many steps', starter: 'To do … I had to go through too many steps: …' },
  },
  general[0],
  {
    es: { id: 'confusing', label: 'No entiendo qué me pide esta pantalla', starter: 'No entiendo qué me pide … en esta pantalla.' },
    en: { id: 'confusing', label: "I don't understand what this screen asks of me", starter: "I don't understand what … asks of me on this screen." },
  },
  {
    es: { id: 'slow', label: 'Me toma mucho tiempo', starter: 'Me toma mucho tiempo hacer …' },
    en: { id: 'slow', label: 'It takes me too long', starter: 'It takes me too long to …' },
  },
  general[3],
];

const BY_PROFILE: Record<ObservationProfile, Localized[]> = { general, enfermeria };

export function getProfileShortcuts(profile: ObservationProfile, lang: ObservationLang): ObservationShortcut[] {
  return (BY_PROFILE[profile] ?? general).map(item => ({ ...item[lang] }));
}

/** Etiqueta legible de un atajo conocido (de cualquier perfil). Si el id está en varios perfiles, prevalece `general`. */
export function findShortcutLabel(id: string, lang: ObservationLang): string | undefined {
  const profiles = Object.keys(BY_PROFILE) as ObservationProfile[];
  const ordered = [...profiles.filter(p => p === 'general'), ...profiles.filter(p => p !== 'general')];
  for (const profile of ordered) {
    const found = BY_PROFILE[profile].find(item => item.es.id === id);
    if (found) return found[lang].label;
  }
  return undefined;
}

/** Atajos efectivos: `custom` sustituye a los del perfil; se descartan los de id inválido o duplicado. */
export function resolveShortcuts(
  profile: ObservationProfile,
  lang: ObservationLang,
  custom?: ObservationShortcut[],
): ObservationShortcut[] {
  if (!custom) return getProfileShortcuts(profile, lang);
  const seen = new Set<string>();
  const out: ObservationShortcut[] = [];
  for (const item of custom) {
    if (!item || typeof item.id !== 'string' || !SHORTCUT_ID_PATTERN.test(item.id) || seen.has(item.id)) continue;
    if (typeof item.label !== 'string' || !item.label.trim()) continue;
    seen.add(item.id);
    out.push({
      id: item.id,
      label: item.label.slice(0, 120),
      ...(typeof item.starter === 'string' ? { starter: item.starter.slice(0, 300) } : {}),
    });
  }
  return out;
}
