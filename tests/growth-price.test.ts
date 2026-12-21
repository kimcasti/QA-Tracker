import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  GROWTH_PRICE_COP,
  formatBillingRequestPrice,
  formatCop,
  formatGrowthPriceLabel,
  formatGrowthPriceSentence,
  formatRateDate,
  formatUsdAmount,
  formatUsdApproxLabel,
  formatUsdApproxTooltip,
  parseGrowthPricing,
} from '../src/modules/plans/utils/growthPrice';
import {
  buildProjectUpgradeWhatsAppMessage,
  buildUpgradeContactUrl,
  getProjectLimitReachedMessage,
} from '../src/modules/projects/utils/projectUpgrade';

const base = { organizationName: 'Org', currentCount: 3, limit: 3 };

test('el precio base de Growth es 24.900 COP', () => {
  assert.equal(GROWTH_PRICE_COP, 24900);
  assert.equal(formatCop(GROWTH_PRICE_COP), '24.900');
  assert.equal(formatGrowthPriceLabel(), '24.900 COP / mes');
});

test('los dólares se muestran en es-CO con dos decimales', () => {
  assert.equal(formatUsdAmount(7.1), '7,10');
  assert.equal(formatUsdAmount(7.104), '7,10');
  assert.equal(formatUsdAmount(1234.5), '1.234,50');
  assert.equal(formatUsdApproxLabel(7.1), 'aprox. 7,10 USD');
});

test('sin dólares válidos no hay línea secundaria ni huecos', () => {
  for (const value of [null, undefined, 0, -1, Number.NaN, Infinity]) {
    assert.equal(formatUsdApproxLabel(value), null);
    assert.equal(formatGrowthPriceSentence(value), '24.900 COP/mes');
  }
});

test('la frase lleva el paréntesis solo si hay dato', () => {
  assert.equal(formatGrowthPriceSentence(7.1), '24.900 COP/mes (aprox. 7,10 USD)');
});

test('la ayuda cita la TRM con la fecha en dd/mm/aaaa', () => {
  assert.equal(formatRateDate('2026-12-16'), '16/12/2026');
  assert.equal(formatRateDate('basura'), null);
  assert.equal(
    formatUsdApproxTooltip({ exchangeRateDate: '2026-12-16' }),
    'Según la TRM del 16/12/2026. El cobro es en pesos.',
  );
  assert.match(formatUsdApproxTooltip({ exchangeRateDate: null }), /El cobro es en pesos\.$/);
});

test('parseGrowthPricing acepta el contrato y degrada lo que no sea fiable', () => {
  assert.deepEqual(
    parseGrowthPricing({
      data: {
        growth: {
          priceMonthlyCop: 24900,
          priceMonthlyUsd: 7.1,
          exchangeRate: 3500,
          exchangeRateDate: '2026-12-16',
        },
      },
    }),
    { usd: 7.1, exchangeRate: 3500, exchangeRateDate: '2026-12-16' },
  );
  const empty = { usd: null, exchangeRate: null, exchangeRateDate: null };
  assert.deepEqual(parseGrowthPricing({ data: { growth: { priceMonthlyUsd: null } } }), empty);
  assert.deepEqual(parseGrowthPricing({ data: { growth: { priceMonthlyUsd: '7.1' } } }), empty);
  assert.deepEqual(parseGrowthPricing({}), empty);
  assert.deepEqual(parseGrowthPricing(null), empty);
});

test('mensaje de límite de proyectos con y sin dólares', () => {
  assert.match(
    getProjectLimitReachedMessage({ ...base, upgradePriceMonthlyUsd: 7.1 }),
    /Actualiza a Growth por 24\.900 COP\/mes \(aprox\. 7,10 USD\) para seguir/,
  );
  const withoutUsd = getProjectLimitReachedMessage({ ...base, upgradePriceMonthlyUsd: null });
  assert.match(withoutUsd, /Actualiza a Growth por 24\.900 COP\/mes para seguir/);
  assert.equal(withoutUsd.includes('USD'), false);
});

test('WhatsApp: todas las variantes, con y sin dólares', () => {
  for (const usd of [7.1, null, undefined]) {
    const approx = usd ? ' (aprox. 7,10 USD)' : '';
    const capacity = buildProjectUpgradeWhatsAppMessage({ ...base, upgradePriceMonthlyUsd: usd });
    assert.match(capacity, new RegExp(`plan Growth de 24\\.900 COP/mes${approx.replace(/[().]/g, '\\$&')}\\. Ya alcancé el límite de 3 proyectos`));

    const users = buildProjectUpgradeWhatsAppMessage({
      ...base,
      upgradePriceMonthlyUsd: usd,
      messageVariant: 'user-capacity',
    });
    assert.match(users, /Growth de 24\.900 COP\/mes/);
    assert.equal(users.includes('USD'), Boolean(usd));

    const renewal = buildProjectUpgradeWhatsAppMessage({
      ...base,
      limit: 0,
      upgradePriceMonthlyUsd: usd,
      messageVariant: 'renewal',
      currentPlan: 'growth',
    });
    assert.match(renewal, /quiero renovar el plan Growth para Org/);
    assert.match(renewal, /Growth cuesta 24\.900 COP\/mes/);
    assert.equal(renewal.includes('USD'), Boolean(usd));
    assert.equal(renewal.includes('límite'), false);
    assert.equal(renewal.includes('0 proyectos'), false);

    const ai = buildProjectUpgradeWhatsAppMessage({
      ...base,
      upgradePriceMonthlyUsd: usd,
      messageVariant: 'ai-access',
    });
    assert.match(ai, /activar Growth para Org/);
  }
});

test('la renovación de Enterprise no cita el precio de Growth', () => {
  const text = buildProjectUpgradeWhatsAppMessage({
    ...base,
    upgradePriceMonthlyUsd: 7.1,
    messageVariant: 'renewal',
    currentPlan: 'enterprise',
  });
  assert.match(text, /renovar el plan Enterprise/);
  assert.equal(text.includes('COP'), false);
});

test('la URL de contacto lleva pesos siempre y dólares solo si existen', () => {
  const configuredUrl = 'https://contacto.example/upgrade';
  const withUsd = new URL(
    buildUpgradeContactUrl({ ...base, upgradePriceMonthlyUsd: 7.1 }, { configuredUrl }),
  );
  assert.equal(withUsd.searchParams.get('priceMonthlyCop'), '24900');
  assert.equal(withUsd.searchParams.get('priceMonthlyUsd'), '7.1');

  const withoutUsd = new URL(
    buildUpgradeContactUrl({ ...base, upgradePriceMonthlyUsd: null }, { configuredUrl }),
  );
  assert.equal(withoutUsd.searchParams.get('priceMonthlyCop'), '24900');
  assert.equal(withoutUsd.searchParams.has('priceMonthlyUsd'), false);

  const whatsApp = buildUpgradeContactUrl(
    { ...base, upgradePriceMonthlyUsd: 7.1 },
    { whatsAppPhone: '+57 300 123 4567' },
  );
  assert.match(whatsApp, /^https:\/\/wa\.me\/573001234567\?text=/);
  assert.match(decodeURIComponent(whatsApp), /24\.900 COP\/mes \(aprox\. 7,10 USD\)/);
});

test('Superadmin: solicitudes nuevas y antiguas', () => {
  assert.equal(
    formatBillingRequestPrice({ priceMonthlyCop: 24900, priceMonthlyUsd: 7.1 }),
    '24.900 COP/mes (aprox. 7,10 USD)',
  );
  assert.equal(formatBillingRequestPrice({ priceMonthlyCop: 24900, priceMonthlyUsd: null }), '24.900 COP/mes');
  // Antigua: sin pesos y con el valor viejo en dólares.
  assert.equal(formatBillingRequestPrice({ priceMonthlyCop: null, priceMonthlyUsd: 5 }), '$5 USD/mes');
  assert.equal(formatBillingRequestPrice({ priceMonthlyUsd: 5 }), '$5 USD/mes');
  assert.equal(formatBillingRequestPrice({}), '-');
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

test('no quedan precios sueltos de Growth en src', () => {
  const forbidden = [
    /\?\? 5\b/,
    /upgradePriceMonthlyUsd\s*=\s*5\b/,
    /DEFAULT_PRO_PLAN_PRICE_MONTHLY_USD/,
    /growthPriceLabel/,
    /GROWTH_PRICE\b/,
    /\$24\.900/,
    /Growth de \$\$\{/,
    /por \$\$\{upgradePriceMonthlyUsd\}/,
  ];
  const offenders: string[] = [];
  for (const file of sourceFiles(join(process.cwd(), 'src'))) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      if (pattern.test(text)) offenders.push(`${file}: ${pattern}`);
    }
  }
  assert.deepEqual(offenders, []);
});
