import { currentLocale } from '../../../i18n/format';

export const DEFAULT_CURRENCY = 'USD';

type ProposalCurrencyInfo = {
  documentId?: string;
  id?: string;
  isPrimary?: boolean;
  currency?: string | null;
};

/**
 * `currency` es texto libre en la propuesta. Devuelve un código ISO 4217 válido
 * (tres letras, en mayúsculas) o `undefined` si no lo es, para que `Intl` no lance `RangeError`.
 */
export function normalizeCurrencyCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : undefined;
}

/**
 * Moneda de una unidad de entrega: la de su propuesta asociada; si no tiene, la de la
 * propuesta principal del proyecto; si tampoco hay, USD.
 */
export function resolveDeliveryUnitCurrency(
  proposalDocumentId: string | null | undefined,
  proposals: readonly ProposalCurrencyInfo[] | null | undefined,
): string {
  const list = proposals ?? [];
  const associated = proposalDocumentId
    ? list.find(item => (item.documentId || item.id) === proposalDocumentId)
    : undefined;
  const primary = list.find(item => item.isPrimary);

  return (
    normalizeCurrencyCode(associated?.currency) ||
    normalizeCurrencyCode(primary?.currency) ||
    DEFAULT_CURRENCY
  );
}

/** Importe con el código de moneda delante (p. ej. `COP 1.200.000`), formato del idioma activo (es-CO en español). Nunca lanza. */
export function formatAmountWithCurrencyCode(value: number, currency?: string | null): string {
  const code = normalizeCurrencyCode(currency) || DEFAULT_CURRENCY;
  try {
    return new Intl.NumberFormat(currentLocale(), {
      style: 'currency',
      currency: code,
      currencyDisplay: 'code',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
      .format(value)
      .replace(/ /g, ' ');
  } catch {
    return `${code} ${value.toLocaleString(currentLocale())}`;
  }
}
