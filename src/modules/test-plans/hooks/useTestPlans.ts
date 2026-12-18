import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TestPlan } from '../types/model';
import { getTestPlans, removeTestPlan, saveTestPlan } from '../services/testPlansService';

export function useTestPlans(projectId?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['test-plans', projectId],
    queryFn: () => Promise.resolve(getTestPlans(projectId)),
    enabled: Boolean(projectId),
  });

  // Todos los calendarios (de un proyecto o globales) y las comprobaciones de disponibilidad.
  const invalidateCalendars = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['test-plans'] }),
      queryClient.invalidateQueries({ queryKey: ['event-availability'] }),
    ]);

  const saveMutation = useMutation({
    mutationFn: (plan: TestPlan) => Promise.resolve(saveTestPlan(plan)),
    onSuccess: invalidateCalendars,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => Promise.resolve(removeTestPlan(id)),
    onSuccess: invalidateCalendars,
  });

  return {
    ...query,
    save: saveMutation.mutateAsync,
    delete: deleteMutation.mutateAsync,
  };
}
