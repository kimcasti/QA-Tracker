import {useMemo, useState} from 'react';
import {EditOutlined} from '@ant-design/icons';
import {excerpt, formatNoteStamp} from '../format';
import {countImages, NOTE_TONES, noteTypeLabel} from '../note-types';
import {tn, t} from '../strings';
import {stripHtmlToText} from '../../../../src/utils/evidenceRichText';
import type {ExploratoryNote} from '../../../../src/modules/test-runs/types/exploratory';
import {RichContent} from './RichContent';

const COLLAPSED_COUNT = 3;

type Props = {
  notes: ExploratoryNote[];
  functionalityLabel: (id: string) => string;
  canEdit: boolean;
  disabled: boolean;
  onEdit: (note: ExploratoryNote) => void;
};

/** Notas ya guardadas: las 3 más recientes y, si se pide, todas. Cada una se despliega en modo lectura. */
export function NoteList({notes, functionalityLabel, canEdit, disabled, onEdit}: Props) {
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const sorted = useMemo(() => [...notes].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)), [notes]);
  const visible = showAll ? sorted : sorted.slice(0, COLLAPSED_COUNT);

  return (
    <section className="card" aria-labelledby="notes-title">
      <h2 id="notes-title">{t('notes.title', {n: notes.length})}</h2>
      {!notes.length && <p className="empty-state">{t('notes.empty')}</p>}
      {notes.length > 0 && (
        <ul className="note-list" aria-label={t('notes.listLabel')}>
          {visible.map(note => {
            const open = openId === note.id;
            const text = note.title.trim() || excerpt(stripHtmlToText(note.contentHtml), 80) || t('notes.untitled');
            const images = countImages(note.contentHtml);
            return (
              <li key={note.id} className="note-item">
                <button type="button" className="note-summary" aria-expanded={open} onClick={() => setOpenId(open ? null : note.id)}>
                  <span className="note-line">
                    <span className={`chip tone-${NOTE_TONES[note.type]}`}>{noteTypeLabel(note.type)}</span>
                    <span className="note-code">{note.functionalityId}</span>
                    <span className="note-time">{formatNoteStamp(note.updatedAt)}</span>
                  </span>
                  <span className="note-text">
                    {text}
                    {images > 0 && ' ' + t('notes.images', {images: tn('run.images', images)})}
                  </span>
                </button>
                {open && (
                  <div className="note-detail">
                    <p className="note-functionality">{functionalityLabel(note.functionalityId)}</p>
                    <RichContent html={note.contentHtml} />
                    {canEdit && (
                      <button type="button" className="btn btn-secondary" disabled={disabled} onClick={() => onEdit(note)}>
                        <EditOutlined aria-hidden="true" />
                        {t('notes.edit')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {notes.length > COLLAPSED_COUNT && (
        <button type="button" className="btn btn-link" onClick={() => setShowAll(value => !value)}>
          {showAll ? t('notes.showLess') : t('notes.showAll', {n: notes.length})}
        </button>
      )}
    </section>
  );
}
