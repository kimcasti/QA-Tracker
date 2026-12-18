import { Http } from '../../../config/http';
import {
  buildAvailabilityParams,
  chunkPeople,
  mergeAvailability,
  type AvailabilityResult,
  type AvailabilitySlot,
} from '../utils/availability';

async function fetchBatch(slot: AvailabilitySlot, people: string[]): Promise<AvailabilityResult> {
  const response = await Http.get<{ data?: Partial<AvailabilityResult> }>('/api/test-plan-availability', {
    params: buildAvailabilityParams(slot, people),
  });
  const data = response.data?.data;
  return {
    people: Array.isArray(data?.people) ? data.people : [],
    unknownPeople: Array.isArray(data?.unknownPeople) ? data.unknownPeople : [],
  };
}

/** Consulta la disponibilidad en lotes de 50 personas y une los resultados. */
export async function getEventAvailability(slot: AvailabilitySlot, people: string[]): Promise<AvailabilityResult> {
  const batches = chunkPeople(people);
  if (batches.length === 0) return { people: [], unknownPeople: [] };
  return mergeAvailability(await Promise.all(batches.map(batch => fetchBatch(slot, batch))));
}
