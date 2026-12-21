/**
 * Único punto de verdad del precio de Growth en el cliente.
 * El cobro es siempre en pesos (COP); los dólares son una referencia aproximada
 * calculada por la API con la tasa del día y pueden no estar disponibles.
 */
import { currentLanguage, formatDate, tr } from '../../../i18n/format';

export const GROWTH_PRICE_COP = 24900;

export type GrowthPricing = {
  /** Equivalente aproximado en dólares, o `null` si no hay dato fiable. */
  usd: number | null;
  /** Pesos por dólar usados para el cálculo (TRM). */
  exchangeRate: number | null;
  /** Fecha de la tasa, `YYYY-MM-DD`. */
  exchangeRateDate: string | null;
};

export const EMPTY_GROWTH_PRICING: GrowthPricing = {
  usd: null,
  exchangeRate: null,
  exchangeRateDate: null,
};

function groupThousands(integerPart: string) {
  return integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Un valor en dólares solo es usable si es un número finito mayor que cero. */
export function normalizeUsd(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function groupThousandsEn(integerPart: string) {
  return integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Pesos con los separadores del idioma activo (`24.900` en español, `24,900` en inglés). */
function localizedCop(value: number) {
  const integerPart = String(Math.round(value));
  return currentLanguage() === 'en' ? groupThousandsEn(integerPart) : groupThousands(integerPart);
}

/** Dólares con los separadores del idioma activo (`7,10` en español, `7.10` en inglés). */
function localizedUsdAmount(value: number) {
  if (currentLanguage() !== 'en') return formatUsdAmount(value);
  const [integerPart, decimals] = value.toFixed(2).split('.');
  return `${groupThousandsEn(integerPart)}.${decimals}`;
}

/** `24900` -> `24.900` (es-CO). */
export function formatCop(value: number) {
  return groupThousands(String(Math.round(value)));
}

/** `7.1` -> `7,10` (es-CO, siempre 2 decimales). */
export function formatUsdAmount(value: number) {
  const [integerPart, decimals] = value.toFixed(2).split('.');
  return `${groupThousands(integerPart)},${decimals}`;
}

/** `2026-12-16` -> `16/12/2026`; `null` si el formato no es válido. */
export function formatRateDate(value?: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

/** Pantalla: `24.900 COP / mes`. */
export function formatGrowthPriceLabel() {
  return tr('admin.price.perMonthLabel', { price: localizedCop(GROWTH_PRICE_COP) });
}

/** Línea secundaria: `aprox. 7,10 USD`, o `null` sin dato. */
export function formatUsdApproxLabel(usd?: number | null) {
  const value = normalizeUsd(usd);
  return value === null ? null : tr('admin.price.approx', { amount: localizedUsdAmount(value) });
}

/** Texto de ayuda de la línea en dólares. */
export function formatUsdApproxTooltip(pricing: Pick<GrowthPricing, 'exchangeRateDate'>) {
  const date = formatRateDate(pricing.exchangeRateDate);
  if (!date) return tr('admin.price.rateTooltipToday');
  const [day, month, year] = date.split('/').map(Number);
  return tr('admin.price.rateTooltipDate', { date: formatDate(new Date(year, month - 1, day), 'short') });
}

/** Frases y WhatsApp: `24.900 COP/mes (aprox. 7,10 USD)`, o sin paréntesis si no hay dato. */
export function formatGrowthPriceSentence(usd?: number | null) {
  const base = tr('admin.price.perMonth', { price: localizedCop(GROWTH_PRICE_COP) });
  const approx = formatUsdApproxLabel(usd);
  return approx ? `${base} (${approx})` : base;
}

type BillingRequestPrice = {
  priceMonthlyCop?: number | null;
  priceMonthlyUsd?: number | null;
};

/**
 * «Precio estimado» de una solicitud de upgrade. Las solicitudes nuevas traen pesos y
 * dólares aproximados; las antiguas solo traen dólares (p. ej. «5 USD/mes»).
 */
export function formatBillingRequestPrice({ priceMonthlyCop, priceMonthlyUsd }: BillingRequestPrice) {
  const usd = normalizeUsd(priceMonthlyUsd);

  if (typeof priceMonthlyCop === 'number' && Number.isFinite(priceMonthlyCop) && priceMonthlyCop > 0) {
    const base = tr('admin.price.perMonth', { price: localizedCop(priceMonthlyCop) });
    return usd === null ? base : `${base} (${tr('admin.price.approx', { amount: localizedUsdAmount(usd) })})`;
  }

  if (usd !== null) {
    return tr('admin.price.usdPerMonth', { amount: Number.isInteger(usd) ? usd : localizedUsdAmount(usd) });
  }

  return '-';
}

type PricingResponse = {
  data?: {
    growth?: {
      priceMonthlyUsd?: unknown;
      exchangeRate?: unknown;
      exchangeRateDate?: unknown;
    };
  };
};

/** Interpreta la respuesta de `GET /api/pricing`; lo que no sea fiable se queda en `null`. */
export function parseGrowthPricing(payload: unknown): GrowthPricing {
  const growth = (payload as PricingResponse | null)?.data?.growth;
  if (!growth) return EMPTY_GROWTH_PRICING;

  const exchangeRate =
    typeof growth.exchangeRate === 'number' &&
    Number.isFinite(growth.exchangeRate) &&
    growth.exchangeRate > 0
      ? growth.exchangeRate
      : null;
  const exchangeRateDate =
    typeof growth.exchangeRateDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(growth.exchangeRateDate)
      ? growth.exchangeRateDate
      : null;

  return { usd: normalizeUsd(growth.priceMonthlyUsd), exchangeRate, exchangeRateDate };
}
