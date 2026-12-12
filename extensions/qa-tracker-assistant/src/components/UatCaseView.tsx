import {useRef} from 'react';
import type React from 'react';
import {Tooltip} from 'antd';
import {CameraOutlined, LeftOutlined, RightOutlined, SaveOutlined, StepForwardOutlined} from '@ant-design/icons';
import EvidenceRichEditor from '../../../../src/components/EvidenceRichEditor';
import {evidenceImageSources, sanitizeEvidence} from '../browser';
import {hasMeaningfulEvidenceContent} from '../../../../src/utils/evidenceRichText';
import {t} from '../strings';
import {SAFE_DATA_IMAGE, UAT_RESULTS, type UatCase, type UatSession, type UatValues, type UatResultValue} from '../uat-types';
import {RadioChips} from './RadioChips';
import {useDictationGuard} from './useDictationGuard';
import {RichContent} from './RichContent';
import {resultLabel, resultTone} from './UatList';

type Props = {
  item: UatCase;
  position: number;
  total: number;
  session: UatSession;
  draft: UatValues;
  /** Evidencia que hay hoy en el servidor para este caso (vacía si no hay). */
  savedEvidence: string;
  /** La evaluación admite cambios y este caso sigue asignado. */
  canEdit: boolean;
  /** Hay un guardado o una captura por revisar. */
  locked: boolean;
  dirty: boolean;
  canSave: boolean;
  captureInReview: boolean;
  editorVersion: number;
  editorRef: React.RefObject<HTMLDivElement | null>;
  capturePreview: React.ReactNode;
  onBackToList: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onResult: (value: UatResultValue) => void;
  onNotes: (html: string) => void;
  onCapture: () => void;
  onSave: () => void;
  onSaveAndNext: () => void;
  onSkip: () => void;
  onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => void;
  onImageInput: (event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>) => void;
};

const SECTIONS = [
  ['description', 'uat.case.description'],
  ['preconditions', 'uat.case.preconditions'],
  ['testSteps', 'uat.case.steps'],
  ['expectedResult', 'uat.case.expected'],
] as const;

/** Un caso de prueba: qué hacer, qué se espera y dónde registrar el resultado. */
export function UatCaseView(props: Props) {
  const {item, position, total, session, draft, savedEvidence, canEdit, locked, dirty, canSave, captureInReview, editorVersion, editorRef} = props;
  const resultOptions = UAT_RESULTS.map(value => ({value, label: resultLabel(value), tone: resultTone(value)}));
  const canChangeResult = canEdit && !!session.allowResultEditing;
  const canComment = canEdit && !!session.allowCommentEditing;
  const needsExplanation = (draft.result === 'failed' || draft.result === 'blocked') && !hasMeaningfulEvidenceContent(draft.notes);
  // La imagen se ve una sola vez: dentro del comentario. El recuadro aparte solo sale si la evidencia no está ya en él.
  const showEvidence = !!draft.evidenceImage && SAFE_DATA_IMAGE.test(draft.evidenceImage) && !evidenceImageSources(draft.notes).includes(draft.evidenceImage);
  const evidenceSaved = draft.evidenceImage === savedEvidence;
  // El dictado pide permiso del micrófono una sola vez (en una pestaña); mientras tanto el clic se frena y se explica.
  const dictationActive = canComment && !locked;
  const dictation = useDictationGuard(item.documentId, dictationActive);
  // El editor compartido cancela el dictado cuando el valor que recibe deja de coincidir con su propio HTML (algo que
  // pasa con el comentario vacío o al sanear el HTML). Se le devuelve el HTML que él mismo emitió mientras el borrador
  // siga siendo su versión saneada, y `<p></p>` (lo que él produce) si está vacío: así el dictado no se corta solo.
  const emitted = useRef({raw: '', clean: ''});
  const editorValue = draft.notes === '' ? '<p></p>' : emitted.current.clean === draft.notes ? emitted.current.raw : draft.notes;
  const feature = item.functionality?.name
    ? item.functionality.module
      ? t('uat.case.feature', {module: item.functionality.module, name: item.functionality.name})
      : item.functionality.name
    : '';

  return (
    <>
      <nav className="case-nav" aria-label={t('uat.case.position', {n: position, total})}>
        <button type="button" className="btn btn-link" onClick={props.onBackToList}>
          {t('uat.case.backToList')}
        </button>
        <span className="case-position">{t('uat.case.position', {n: position, total})}</span>
        <Tooltip title={t('uat.case.previous')}>
          <button type="button" className="icon-button" aria-label={t('uat.case.previous')} disabled={!props.onPrevious} onClick={props.onPrevious}>
            <LeftOutlined aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={t('uat.case.next')}>
          <button type="button" className="icon-button" aria-label={t('uat.case.next')} disabled={!props.onNext} onClick={props.onNext}>
            <RightOutlined aria-hidden="true" />
          </button>
        </Tooltip>
      </nav>

      <section className="card" aria-labelledby="case-title">
        <h2 id="case-title" tabIndex={-1}>{item.testCase?.title || item.documentId}</h2>
        {feature && <p className="card-help">{feature}</p>}
        {SECTIONS.map(([field, label]) => {
          const html = item.testCase?.[field];
          return html && hasMeaningfulEvidenceContent(html) ? (
            <div key={field} className="case-section">
              <h3>{t(label)}</h3>
              <RichContent html={html} />
            </div>
          ) : null;
        })}
      </section>

      <section className="card" aria-label={t('uat.case.result')} onKeyDownCapture={props.onKeyDownCapture}>
        <RadioChips legend={t('uat.case.result')} options={resultOptions} value={draft.result} size="big" disabled={!canChangeResult || locked} onChange={props.onResult} />
        {!session.allowResultEditing && <p className="field-hint">{t('uat.case.resultLocked')}</p>}

        <div
          className="editor-wrap editor-wrap-uat"
          ref={editorRef}
          onClickCapture={dictation.onClickCapture}
          onPasteCapture={props.onImageInput}
          onDropCapture={props.onImageInput}
        >
          <EvidenceRichEditor
            key={editorVersion}
            aria-label={t('uat.case.comments')}
            placeholder={t('uat.case.commentsPlaceholder')}
            value={editorValue}
            onChange={html => {
              emitted.current = {raw: html, clean: sanitizeEvidence(html)};
              props.onNotes(html);
            }}
            disabled={!canComment || locked}
            showFormatting={false}
            showMarkers={false}
            showTables={false}
            showImageUpload={false}
            dictationPlacement="header"
            headerLabel={<h3 id="comments-title">{t('uat.case.comments')}</h3>}
            voiceSessionKey={item.documentId}
          />
        </div>
        {dictation.notice}
        {showEvidence && (
          <figure className="evidence">
            <figcaption>{t(evidenceSaved ? 'uat.case.evidence' : 'uat.case.evidencePending')}</figcaption>
            <img src={draft.evidenceImage} alt={t('uat.case.evidenceAlt')} />
          </figure>
        )}
        {!session.allowCommentEditing && <p className="field-hint">{t('uat.case.commentsLocked')}</p>}
        {needsExplanation && canComment && <p className="field-hint">{t('uat.case.explain')}</p>}

        {props.capturePreview}
        {captureInReview && <p className="field-hint">{t('editor.captureFirst')}</p>}

        <div className="button-row">
          {session.allowEvidenceUpload && (
            <button type="button" className="btn btn-secondary" disabled={!canEdit || locked} onClick={props.onCapture}>
              <CameraOutlined aria-hidden="true" />
              {t('uat.case.capture')}
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn btn-secondary" disabled={!canSave} onClick={props.onSave}>
              <SaveOutlined aria-hidden="true" />
              {t('uat.case.save')}
            </button>
          )}
          {canEdit && dirty ? (
            <button type="button" className="btn btn-primary" disabled={!canSave} onClick={props.onSaveAndNext}>
              <StepForwardOutlined aria-hidden="true" />
              {t('uat.case.saveNext')}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={locked} onClick={props.onSkip}>
              <StepForwardOutlined aria-hidden="true" />
              {t('uat.case.next')}
            </button>
          )}
        </div>
        {canEdit && <p className="field-hint">{t('editor.shortcut')}</p>}
      </section>
    </>
  );
}
