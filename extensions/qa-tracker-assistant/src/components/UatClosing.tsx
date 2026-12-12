import {useState} from 'react';
import {CheckCircleOutlined, FlagOutlined} from '@ant-design/icons';
import {ConfirmDialog} from './ConfirmDialog';
import {resultOf} from './UatList';
import {formatShortDate, formatTime} from '../format';
import {t, tn} from '../strings';
import type {UatCase, UatSession} from '../uat-types';
import {hasMeaningfulEvidenceContent} from '../../../../src/utils/evidenceRichText';

export type UatSummary = {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  /** Pruebas sin resultado. */
  missing: number;
  /** Pruebas fallidas o bloqueadas cuyo comentario está vacío. */
  unexplained: number;
};

/** Cuenta los resultados registrados en la lista de pruebas. */
export function summarize(results: UatCase[]): UatSummary {
  const summary: UatSummary = {total: results.length, passed: 0, failed: 0, blocked: 0, missing: 0, unexplained: 0};
  for (const item of results) {
    const result = resultOf(item);
    if (result === 'not_executed') summary.missing++;
    else summary[result]++;
    if ((result === 'failed' || result === 'blocked') && !hasMeaningfulEvidenceContent(item.notes)) summary.unexplained++;
  }
  return summary;
}

/** «2 aprobadas, 1 fallida». Omite los grupos en cero. */
function resultGroups(summary: UatSummary): string[] {
  return [
    summary.passed ? tn('uat.close.passed', summary.passed) : '',
    summary.failed ? tn('uat.close.failed', summary.failed) : '',
    summary.blocked ? tn('uat.close.blocked', summary.blocked) : '',
  ].filter(Boolean);
}

type Props = {
  results: UatCase[];
  session: UatSession;
  /** La evaluación sigue abierta: activa, sin vencer y editable. */
  canFinalize: boolean;
  /** La evaluación ya se finalizó. */
  completed: boolean;
  /** Pruebas con cambios sin guardar. */
  draftCount: number;
  /** Todavía no se sabe si hay borradores respaldados. */
  checkingDrafts: boolean;
  busy: boolean;
  /** No se pudo confirmar un intento anterior: no se vuelve a enviar hasta actualizar. */
  uncertain: boolean;
  onConfirm: () => void;
};

/** «Cierre de evaluación»: debajo de «Tus pruebas». Solo en la vista de lista. */
export function UatClosing({results, session, canFinalize, completed, draftCount, checkingDrafts, busy, uncertain, onConfirm}: Props) {
  const [open, setOpen] = useState(false);
  const summary = summarize(results);
  if (!completed && (!canFinalize || !results.length)) return null;

  if (completed) {
    const date = formatShortDate(session.completedAt);
    const time = formatTime(session.completedAt);
    const groups = [tn('uat.close.passed', summary.passed), tn('uat.close.failed', summary.failed), tn('uat.close.blocked', summary.blocked)];
    return (
      <section className="card close-card" aria-labelledby="uat-close-title">
        <h2 id="uat-close-title" tabIndex={-1}>
          {t('uat.close.title')}
        </h2>
        <p className="close-done">
          <CheckCircleOutlined aria-hidden="true" />
          {t('uat.close.doneTitle')}
        </p>
        {date && <p className="field-hint">{time ? t('uat.close.doneDate', {date, time}) : t('uat.close.doneDateOnly', {date})}</p>}
        <p className="close-chips">
          <span className="chip tone-green">{groups[0]}</span>
          <span className="chip tone-red">{groups[1]}</span>
          <span className="chip tone-amber">{groups[2]}</span>
        </p>
        <p className="field-hint">{t('uat.close.doneHelp')}</p>
      </section>
    );
  }

  const ready = summary.missing === 0 && draftCount === 0 && !checkingDrafts && !uncertain;
  return (
    <section className="card close-card" aria-labelledby="uat-close-title">
      <h2 id="uat-close-title" tabIndex={-1}>
        {t('uat.close.title')}
      </h2>
      <p className="card-help">{t('uat.close.intro')}</p>
      <button type="button" className={`btn ${ready ? 'btn-primary' : 'btn-secondary'} btn-block`} disabled={!ready || busy} onClick={() => setOpen(true)}>
        <FlagOutlined aria-hidden="true" />
        {t('uat.close.button')}
      </button>
      {summary.missing > 0 && <p className="field-hint">{tn('uat.close.missing', summary.missing)}</p>}
      {draftCount > 0 && <p className="field-hint">{tn('uat.close.drafts', draftCount)}</p>}
      {checkingDrafts && summary.missing === 0 && <p className="field-hint">{t('uat.close.checking')}</p>}

      <ConfirmDialog
        open={open}
        title={t('uat.close.dialogTitle')}
        onCancel={() => setOpen(false)}
        actions={[
          {key: 'cancel', label: t('common.cancel')},
          {key: 'finish', label: t('uat.close.button'), variant: 'primary'},
        ]}
        onAction={action => {
          setOpen(false);
          if (action === 'finish') onConfirm();
        }}
      >
        <p>{tn('uat.close.registered', summary.total, {detail: resultGroups(summary).join(', ')})}</p>
        {summary.unexplained > 0 && <p className="field-hint close-warning">{tn('uat.close.unexplained', summary.unexplained)}</p>}
        <p>{t('uat.close.lockWarning')}</p>
      </ConfirmDialog>
    </section>
  );
}
