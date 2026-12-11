import type { ObservationStatus } from '../types/contract';

export const OBSERVATION_STATUS_COLORS: Record<ObservationStatus, string> = {
  pending: 'gold',
  in_progress: 'blue',
  resolved: 'green',
};
