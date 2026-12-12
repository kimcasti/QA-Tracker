import {PlayCircleOutlined, ReloadOutlined} from '@ant-design/icons';
import {t, type StringKey} from '../strings';
import type {UatCase, UatResultValue} from '../uat-types';

const TONES: Record<UatResultValue, string> = {passed: 'green', failed: 'red', blocked: 'amber', not_executed: 'gray'};

export function resultOf(item: UatCase): UatResultValue {
  return item.result === 'passed' || item.result === 'failed' || item.result === 'blocked' ? item.result : 'not_executed';
}

export const resultLabel = (value: UatResultValue): string => t(`uat.result.${value}` as StringKey);
export const resultTone = (value: UatResultValue): string => TONES[value];

type Props = {
  results: UatCase[];
  /** Casos con un borrador respaldado. */
  drafts: ReadonlySet<string>;
  disabled: boolean;
  onOpen: (caseId: string) => void;
  onRefresh: () => void;
};

/** «Tus pruebas»: la primera vista al abrir un enlace. */
export function UatList({results, drafts, disabled, onOpen, onRefresh}: Props) {
  const pending = results.find(item => resultOf(item) === 'not_executed');
  const started = results.some(item => resultOf(item) !== 'not_executed');
  return (
    <section className="card" aria-labelledby="uat-list-title">
      <h2 id="uat-list-title">{t('uat.list.title')}</h2>
      {!results.length && <p className="empty-state">{t('uat.list.empty')}</p>}
      {pending && (
        <button type="button" className="btn btn-primary btn-block" disabled={disabled} onClick={() => onOpen(pending.documentId)}>
          <PlayCircleOutlined aria-hidden="true" />
          {started ? t('uat.list.continue') : t('uat.list.start')}
        </button>
      )}
      <ol className="case-list">
        {results.map((item, index) => {
          const result = resultOf(item);
          return (
            <li key={item.documentId}>
              <button type="button" className="case-item" disabled={disabled} onClick={() => onOpen(item.documentId)}>
                <span className="case-title">{`${index + 1}. ${item.testCase?.title || item.documentId}`}</span>
                <span className="case-chips">
                  <span className={`chip tone-${resultTone(result)}`}>{resultLabel(result)}</span>
                  {drafts.has(item.documentId) && <span className="chip tone-amber">{t('uat.list.draft')}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" className="btn btn-secondary" disabled={disabled} onClick={onRefresh}>
        <ReloadOutlined aria-hidden="true" />
        {t('uat.list.refresh')}
      </button>
    </section>
  );
}
