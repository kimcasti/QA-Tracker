import { useGrowthPricing } from '../hooks/useGrowthPricing';
import { formatUsdApproxLabel, formatUsdApproxTooltip } from '../utils/growthPrice';

type GrowthUsdApproxProps = {
  className?: string;
  /**
   * Reserva la altura de la línea aunque aún no haya dato, para que el diseño
   * no salte cuando llegue el valor en dólares.
   */
  reserveSpace?: boolean;
};

/** Línea secundaria `aprox. 7,10 USD`; no pinta nada (ni hueco) si no hay dato. */
export function GrowthUsdApprox({ className = '', reserveSpace = false }: GrowthUsdApproxProps) {
  const pricing = useGrowthPricing();
  const label = formatUsdApproxLabel(pricing.usd);

  if (!label) {
    return reserveSpace ? (
      <span aria-hidden="true" className={`block min-h-[1.25rem] ${className}`} />
    ) : null;
  }

  return (
    <span
      title={formatUsdApproxTooltip(pricing)}
      className={`block cursor-help text-sm ${className}`}
    >
      {label}
    </span>
  );
}
