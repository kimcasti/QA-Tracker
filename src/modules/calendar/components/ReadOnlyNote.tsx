import { Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { getCalendarAccessNote } from '../../workspace/utils/calendarAccess';

const { Text } = Typography;

/** Nota bajo el título: «Solo lectura» (ni crear ni editar) o «Solo crear» (colaboradores en un proyecto). */
export function ReadOnlyNote({ canCreateEvents, canEditEvents }: { canCreateEvents: boolean; canEditEvents: boolean }) {
  const { t } = useTranslation();
  const note = getCalendarAccessNote({
    isViewer: !canCreateEvents && !canEditEvents,
    canCreateEvents,
    canEditEvents,
  });
  if (!note) return null;
  return (
    <Space size={[8, 8]} wrap>
      <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
        {note === 'viewer' ? t('workspace.calendar.note.read_only') : t('workspace.calendar.note.create_only')}
      </Tag>
      <Text type="secondary">
        {note === 'viewer'
          ? t('workspace.calendar.note.read_only_desc')
          : t('workspace.calendar.note.create_only_desc')}
      </Text>
    </Space>
  );
}
