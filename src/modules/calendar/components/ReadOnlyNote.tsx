import { Space, Tag, Typography } from 'antd';
import { getCalendarAccessNote } from '../../workspace/utils/calendarAccess';

const { Text } = Typography;

/** Nota bajo el título: «Solo lectura» (ni crear ni editar) o «Solo crear» (colaboradores en un proyecto). */
export function ReadOnlyNote({ canCreateEvents, canEditEvents }: { canCreateEvents: boolean; canEditEvents: boolean }) {
  const note = getCalendarAccessNote({
    isViewer: !canCreateEvents && !canEditEvents,
    canCreateEvents,
    canEditEvents,
  });
  if (!note) return null;
  return (
    <Space size={[8, 8]} wrap>
      <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
        {note === 'viewer' ? 'Solo lectura' : 'Solo crear'}
      </Tag>
      <Text type="secondary">
        {note === 'viewer'
          ? 'Puedes consultar la agenda, pero no crear ni modificar eventos.'
          : 'Puedes programar eventos nuevos, pero no modificar ni eliminar los existentes.'}
      </Text>
    </Space>
  );
}
