import type { MeetingNote } from '../../types';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { formatMeetingNoteDate, getMeetingNoteDisplayTitle } from './meetingNoteHelpers';

type Props = {
  note: MeetingNote;
  onDelete: (note: MeetingNote) => Promise<unknown>;
  variant?: 'icon' | 'text';
  onDeleted?: () => void;
};

export function MeetingNoteDeleteButton({ note, onDelete, variant = 'icon', onDeleted }: Props) {
  const date = formatMeetingNoteDate(note.date);
  const subject = note.title ? `${getMeetingNoteDisplayTitle(note)} (${date})` : date;
  return (
    <ConfirmDeleteButton
      variant={variant}
      label="Eliminar minuta"
      ariaLabel={`Eliminar minuta: ${subject}`}
      title="¿Eliminar esta minuta?"
      content={
        <>
          <p className="m-0 break-words font-semibold">{subject}</p>
          <p className="m-0 mt-2">Se borrarán también su resumen, decisiones y acciones. No se puede deshacer.</p>
        </>
      }
      successMessage="Minuta eliminada."
      errorMessage="No pudimos eliminar la minuta."
      onConfirm={() => onDelete(note)}
      onDeleted={onDeleted}
    />
  );
}
