import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getEventAvailability } from '../services/availabilityService';
import type { AvailabilitySlot } from '../utils/availability';

const AVAILABILITY_DEBOUNCE_MS = 400;

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Disponibilidad de las personas para un horario. Solo consulta con `enabled` y un horario completo;
 * espera ~400 ms tras el último cambio. Los resultados viejos no pisan a los nuevos: la clave de la
 * consulta incluye el horario y las personas.
 */
export function useEventAvailability(options: {
  enabled: boolean;
  slot: AvailabilitySlot | null;
  people: string[];
}) {
  const { enabled, slot, people } = options;
  const request = useMemo(
    () => (enabled && slot && people.length > 0 ? { slot, people } : null),
    [enabled, slot, people],
  );
  const requestKey = request
    ? JSON.stringify([
        request.slot.projectDocumentId,
        request.slot.date,
        request.slot.time,
        request.slot.endTime ?? null,
        request.slot.timezone,
        request.slot.excludeEvent ?? null,
        [...request.people].sort(),
      ])
    : null;
  const debouncedKey = useDebouncedValue(requestKey, AVAILABILITY_DEBOUNCE_MS);
  const settled = debouncedKey !== null && debouncedKey === requestKey;

  const query = useQuery({
    queryKey: ['event-availability', debouncedKey],
    queryFn: () => getEventAvailability(request!.slot, request!.people),
    enabled: settled && request !== null,
    staleTime: 1000 * 30,
    retry: false,
  });

  // Mientras espera el cambio de horario, no se muestra el resultado del horario anterior.
  return { ...query, data: settled && request ? query.data : undefined, isError: settled && query.isError };
}
