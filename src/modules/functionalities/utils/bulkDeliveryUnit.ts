import type { Functionality } from '../../../types';

/** Valor del selector en lote que significa «quitar la unidad de entrega». */
export const BULK_CLEAR_DELIVERY_UNIT = '__clear_delivery_unit__';

/**
 * Sin valor: no se toca el campo (la clave no se incluye).
 * Quitar: deliveryUnitId queda en undefined y el servicio envía deliveryUnit: null.
 */
export function buildBulkDeliveryUnitUpdate(
  value?: string | null,
): Partial<Pick<Functionality, 'deliveryUnitId' | 'deliveryUnitName'>> {
  if (!value) return {};
  if (value === BULK_CLEAR_DELIVERY_UNIT) return { deliveryUnitId: undefined, deliveryUnitName: undefined };
  return { deliveryUnitId: value };
}
