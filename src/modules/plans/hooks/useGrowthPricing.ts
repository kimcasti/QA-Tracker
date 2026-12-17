import { useQuery } from '@tanstack/react-query';
import { apiUrl } from '../../../config';
import {
  EMPTY_GROWTH_PRICING,
  GROWTH_PRICE_COP,
  parseGrowthPricing,
  type GrowthPricing,
} from '../utils/growthPrice';

const PRICING_STALE_TIME_MS = 6 * 60 * 60 * 1000;
const PRICING_TIMEOUT_MS = 8_000;

// Se usa `fetch` y no el cliente axios para que la portada no cargue más código y
// para que un fallo (API antigua, fuente caída) no llegue al monitor de errores.
async function fetchGrowthPricing(): Promise<GrowthPricing> {
  const response = await fetch(`${apiUrl}/api/pricing`, {
    headers: { Accept: 'application/json' },
    credentials: 'omit',
    signal: AbortSignal.timeout(PRICING_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`pricing ${response.status}`);
  }
  return parseGrowthPricing(await response.json());
}

/**
 * Precio de Growth: siempre 24.900 COP y, cuando la API lo ofrece, el equivalente en dólares.
 * Mientras carga o si falla, `usd` es `null` y la interfaz muestra solo los pesos.
 */
export function useGrowthPricing() {
  const query = useQuery({
    queryKey: ['pricing', 'growth'],
    queryFn: fetchGrowthPricing,
    staleTime: PRICING_STALE_TIME_MS,
    gcTime: PRICING_STALE_TIME_MS,
    retry: 1,
    retryDelay: 10_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const pricing = query.data ?? EMPTY_GROWTH_PRICING;
  return { priceCop: GROWTH_PRICE_COP, ...pricing };
}
