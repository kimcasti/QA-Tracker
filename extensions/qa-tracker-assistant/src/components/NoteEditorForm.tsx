import type React from 'react';
import {CameraOutlined, PlusOutlined, SaveOutlined} from '@ant-design/icons';
import EvidenceRichEditor from '../../../../src/components/EvidenceRichEditor';
import type {ExploratoryNote} from '../../../../src/modules/test-runs/types/exploratory';
import {NOTE_TONES, NOTE_TYPE_LIST, noteTypeLabel, type NoteType} from '../note-types';
import {t, tn} from '../strings';
import {RadioChips} from './RadioChips';

export type FunctionalityOption = {id: string; label: string; /** Notas guardadas de la ejecución en esta funcionalidad. */ noteCount: number};

const optionText = (option: FunctionalityOption) => (option.noteCount > 0 ? tn('editor.functionalityOption', option.noteCount, {label: option.label}) : option.label);

type Props = {
  draft: ExploratoryNote;
  editing: boolean;
  functionalities: FunctionalityOption[];
  /** Hay una operación en curso o una captura por revisar. */
  disabled: boolean;
  captureInReview: boolean;
  canSave: boolean;
  titleOpen: boolean;
  editorVersion: number;
  editorRef: React.RefObject<HTMLDivElement | null>;
  capturePreview: React.ReactNode;
  onOpenTitle: () => void;
  onFunctionality: (id: string) => void;
  onType: (type: NoteType) => void;
  onTitle: (title: string) => void;
  onContent: (html: string) => void;
  onCancelEdit: () => void;
  onCapture: () => void;
  onSave: () => void;
  onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => void;
  onImageInput: (event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>) => void;
};

/** Editor de una nota: funcionalidad, tipo, texto con imágenes, título opcional y acciones. */
export function NoteEditorForm(props: Props) {
  const {draft, editing, functionalities, disabled, captureInReview, canSave, titleOpen, editorVersion, editorRef, capturePreview} = props;
  const typeOptions = NOTE_TYPE_LIST.map(type => ({value: type, label: noteTypeLabel(type), tone: NOTE_TONES[type]}));
  const showTitle = titleOpen || draft.type === 'Bug' || !!draft.title;
  const single = functionalities.length === 1 ? functionalities[0] : undefined;
  const without = functionalities.filter(option => option.noteCount === 0);
  const withNotes = functionalities.filter(option => option.noteCount > 0);
  const renderOption = (option: FunctionalityOption) => (
    <option key={option.id} value={option.id} title={optionText(option)}>
      {optionText(option)}
    </option>
  );

  return (
    <section className="card" aria-labelledby="editor-title" onKeyDownCapture={props.onKeyDownCapture}>
      <div className="card-heading">
        <h2 id="editor-title">{editing ? t('editor.editingNote') : t('editor.newNote')}</h2>
        {editing && (
          <button type="button" className="btn btn-link" disabled={disabled} onClick={props.onCancelEdit}>
            {t('editor.cancelEdit')}
          </button>
        )}
      </div>

      {single ? (
        <p className="field-fixed">
          <span className="field-label">{t('editor.functionality')}</span>
          <span>{optionText(single)}</span>
        </p>
      ) : functionalities.length > 1 ? (
        <>
          <label className="field-label" htmlFor="note-functionality">
            {t('editor.functionality')}
          </label>
          <select id="note-functionality" className="input" value={draft.functionalityId} disabled={disabled} onChange={event => props.onFunctionality(event.target.value)}>
            {without.length > 0 && (
              <optgroup label={t('editor.functionalityWithoutNotes', {n: without.length})}>{without.map(renderOption)}</optgroup>
            )}
            {withNotes.length > 0 && (
              <optgroup label={t('editor.functionalityWithNotes', {n: withNotes.length})}>{withNotes.map(renderOption)}</optgroup>
            )}
          </select>
        </>
      ) : (
        <p className="field-error">{t('editor.noFunctionalities')}</p>
      )}

      <RadioChips legend={t('editor.noteType')} options={typeOptions} value={draft.type} disabled={disabled} onChange={props.onType} />

      <div className="editor-wrap editor-wrap-explorer" ref={editorRef} onPasteCapture={props.onImageInput} onDropCapture={props.onImageInput}>
        <EvidenceRichEditor
          key={editorVersion}
          aria-label={t('editor.contentLabel')}
          placeholder={t('editor.contentPlaceholder')}
          value={draft.contentHtml}
          onChange={props.onContent}
          disabled={disabled}
          showMarkers
          showImageUpload={false}
        />
      </div>

      {showTitle ? (
        <>
          <label className="field-label" htmlFor="note-title">
            {t('editor.titleLabel')}
          </label>
          <input id="note-title" className="input" value={draft.title} disabled={disabled} maxLength={255} onChange={event => props.onTitle(event.target.value)} />
        </>
      ) : (
        <button type="button" className="btn btn-link" disabled={disabled} onClick={props.onOpenTitle}>
          <PlusOutlined aria-hidden="true" />
          {t('editor.addTitle')}
        </button>
      )}

      {capturePreview}

      {captureInReview && <p className="field-hint">{t('editor.captureFirst')}</p>}
      <div className="button-row">
        <button type="button" className="btn btn-secondary" disabled={disabled} onClick={props.onCapture}>
          <CameraOutlined aria-hidden="true" />
          {t('editor.capture')}
        </button>
        <button type="button" className="btn btn-primary" disabled={!canSave} onClick={props.onSave}>
          <SaveOutlined aria-hidden="true" />
          {editing ? t('editor.saveChanges') : t('editor.saveNew')}
        </button>
      </div>
      <p className="field-hint">{t('editor.shortcut')}</p>
    </section>
  );
}
