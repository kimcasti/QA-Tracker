import { tr } from '../../i18n/format';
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
      title: tr('workspace.bugito.all_passed'),
      detail: total === 1 ? tr('workspace.bugito.single_passed') : tr('workspace.bugito.many_passed', { count: total }),
      extras: [],
    };
  }

  const extras: string[] = [];
  if (failed > 0) extras.push(tr('workspace.bugito.failed', { count: failed }));
  if (blocked > 0) extras.push(tr('workspace.bugito.blocked', { count: blocked }));

  const title = kind === 'ciclo' ? tr('workspace.bugito.cycle_done') : tr('workspace.bugito.run_done');
  const detail = total === 0 ? tr('workspace.bugito.none_run') : tr('workspace.bugito.passed_of', { passed, total });
  const pose: BugitoPose = total > 0 && passed * 2 >= total ? 'celebrando' : 'casos-de-prueba';

  return { pose, title, detail, extras };
}
