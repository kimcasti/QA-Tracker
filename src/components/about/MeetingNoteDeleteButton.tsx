import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
  const date = formatMeetingNoteDate(note.date);
  const subject = note.title ? `${getMeetingNoteDisplayTitle(note)} (${date})` : date;
  return (
    <ConfirmDeleteButton
      variant={variant}
      label={t('project.about.meeting.delete')}
      ariaLabel={t('project.about.meeting.delete_aria', { subject })}
      title={t('project.about.meeting.delete_confirm')}
      content={
        <>
          <p className="m-0 break-words font-semibold">{subject}</p>
          <p className="m-0 mt-2">{t('project.about.meeting.delete_consequence')}</p>
        </>
      }
      successMessage={t('project.about.meeting.deleted')}
      errorMessage={t('project.about.meeting.delete_failed')}
      onConfirm={() => onDelete(note)}
      onDeleted={onDeleted}
    />
  );
}
