import type { BugitoPose } from './poses';

export interface CompletionInput {
  kind: 'ciclo' | 'ejecucion';
  total: number;
  passed: number;
  failed: number;
  blocked: number;
}

export interface CompletionSummary {
  pose: BugitoPose;
  title: string;
  detail: string;
  extras: string[];
}

export function summarizeCompletion(input: CompletionInput): CompletionSummary {
  const { kind, total, passed, failed, blocked } = input;

  if (total > 0 && passed === total) {
    return {
      pose: 'reconocimiento',
      title: '¡Todo aprobado!',
      detail: total === 1 ? 'El único caso quedó aprobado.' : `Los ${total} casos quedaron aprobados.`,
      extras: [],
    };
  }

  const extras: string[] = [];
  if (failed > 0) extras.push(failed === 1 ? '1 fallido' : `${failed} fallidos`);
  if (blocked > 0) extras.push(blocked === 1 ? '1 bloqueado' : `${blocked} bloqueados`);

  const title = kind === 'ciclo' ? 'Ciclo finalizado' : 'Ejecución finalizada';
  const detail = total === 0 ? 'Sin casos ejecutados.' : `${passed} de ${total} casos aprobados.`;
  const pose: BugitoPose = total > 0 && passed * 2 >= total ? 'celebrando' : 'casos-de-prueba';

  return { pose, title, detail, extras };
}
