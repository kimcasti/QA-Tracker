/**
 * Ayudas de idioma sin React, para servicios, PDFs, Excel y utilidades.
 *
 * IMPORTANTE: los textos de módulo (constantes a nivel de archivo como
 * `const LABEL = 'Aprobado'`) deben convertirse en funciones que llamen a `tr(...)`
 * en el momento de uso. Si se calculan al cargar el módulo se quedan en el idioma
 * del arranque y no cambian al cambiar de idioma.
 */
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import 'dayjs/locale/en';
import type { TOptions } from 'i18next';
import i18n, { type AppLanguage } from './i18n';

export function currentLanguage(): AppLanguage {
  const lng = (i18n.resolvedLanguage || i18n.language || 'es').toLowerCase();
  return lng.startsWith('en') ? 'en' : 'es';
}

export function currentLocale(): 'es-CO' | 'en-US' {
  return currentLanguage() === 'en' ? 'en-US' : 'es-CO';
}

type DateInput = Date | string | number;

/**
 * Formatos de fecha con nombre. En español reproducen EXACTAMENTE el formato que tenía la aplicación
 * antes de traducirla; en inglés son el equivalente natural. Se aplican con dayjs y el idioma activo
 * (`LanguageProvider` fija el locale de dayjs), así que sirven también para `format=` de los DatePicker.
 *
 * - short: fecha numérica (es 05/03/2026, en 03/05/2026)
 * - shortTime: fecha numérica con hora (es 05/03/2026 14:30, en 03/05/2026 2:30 PM)
 * - medium: fecha con mes abreviado (es 05 mar 2026, en Mar 5, 2026)
 * - commentTime: fecha numérica con hora de 12 horas y coma (comentarios)
 * - dayMonthShort / mediumComma: día y mes sin año (es 05 mar, en Mar 05) y con año tras coma (es 05 mar, 2026, en Mar 05, 2026)
 * - dayMonth / year / time: piezas sueltas (fecha corta de la matriz de ejecución, hora)
 *
 * Los nombres de archivo y otros formatos técnicos (YYYYMMDD, YYYY-MM-DD HH:mm) no usan presets: son iguales en ambos idiomas.
 */
export type DatePreset = 'short' | 'shortTime' | 'medium' | 'commentTime' | 'dayMonth' | 'dayMonthShort' | 'mediumComma' | 'year' | 'time';

const DATE_PATTERNS: Record<DatePreset, Record<AppLanguage, string>> = {
  short: { es: 'DD/MM/YYYY', en: 'MM/DD/YYYY' },
  shortTime: { es: 'DD/MM/YYYY HH:mm', en: 'MM/DD/YYYY h:mm A' },
  medium: { es: 'DD MMM YYYY', en: 'MMM D, YYYY' },
  commentTime: { es: 'DD/MM/YYYY, h:mm A', en: 'MM/DD/YYYY, h:mm A' },
  dayMonth: { es: 'DD MMM,', en: 'MMM DD,' },
  dayMonthShort: { es: 'DD MMM', en: 'MMM DD' },
  mediumComma: { es: 'DD MMM, YYYY', en: 'MMM DD, YYYY' },
  year: { es: 'YYYY', en: 'YYYY' },
  time: { es: 'HH:mm', en: 'h:mm A' },
};

/** Patrón dayjs del preset en el idioma activo (también para `format=` de los DatePicker). */
export function datePattern(preset: DatePreset): string {
  return DATE_PATTERNS[preset][currentLanguage()];
}

/**
 * Locale para `Intl` / `toLocale*String`: en español devuelve el locale exacto que usaba ese sitio antes
 * (`'es'`, `'es-CO'`, `'es-ES'` o `undefined` si usaba el del navegador) y en inglés `'en-US'`.
 */
export function localeFor(esLocale?: string): string | undefined {
  return currentLanguage() === 'en' ? 'en-US' : esLocale;
}

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

function formatPreset(value: DateInput, preset: DatePreset): string {
  const d = dayjs(value);
  return d.isValid() ? d.locale(currentLanguage()).format(datePattern(preset)) : '';
}

export function formatDate(value: DateInput, optsOrPreset?: Intl.DateTimeFormatOptions | DatePreset): string {
  if (typeof optsOrPreset === 'string') return formatPreset(value, optsOrPreset);
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(currentLocale(), optsOrPreset ?? { dateStyle: 'medium' }).format(date);
}

export function formatDateTime(value: DateInput, optsOrPreset?: Intl.DateTimeFormatOptions | DatePreset): string {
  if (typeof optsOrPreset === 'string') return formatPreset(value, optsOrPreset);
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(currentLocale(), optsOrPreset ?? { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatNumber(value: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(currentLocale(), opts).format(value);
}

export function formatCurrency(amount: number, currency: string, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(currentLocale(), { style: 'currency', currency, ...opts }).format(amount);
}

/** `i18n.t` para código fuera de componentes. */
export function tr(key: string, options?: TOptions): string {
  return String(i18n.t(key, options));
}

/** Texto en un idioma concreto, aunque la interfaz esté en otro (p. ej. lo que se envía a la IA, siempre en español). */
export function trIn(lng: AppLanguage, key: string, options?: TOptions): string {
  return String(i18n.t(key, { ...options, lng }));
}
