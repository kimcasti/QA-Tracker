import {formatTime} from '../format';
import {t} from '../strings';

export type SaveStatusKind = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed' | 'uncertain';

type Props = {status: SaveStatusKind; savedAt?: Date | null};

/** Dice siempre si lo escrito ya está en QA Tracker. */
export function SaveStatus({status, savedAt}: Props) {
  const text =
    status === 'saved' && savedAt
      ? t('save.saved', {time: formatTime(savedAt)})
      : status === 'saved' || status === 'idle'
        ? t('save.idle')
        : t(`save.${status}`);
  return (
    <span className={`save-status save-status-${status}`} aria-live="polite" aria-atomic="true">
      {text}
    </span>
  );
}
