import { Space, Tag, Typography } from 'antd';

const { Text } = Typography;

/** Nota de «Solo lectura»: la comparten el calendario del proyecto y el del workspace. */
export function ReadOnlyNote({ canCreateEvents, canEditEvents }: { canCreateEvents: boolean; canEditEvents: boolean }) {
  if (canCreateEvents || canEditEvents) return null;
  return (
    <Space size={[8, 8]} wrap>
      <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
        Solo lectura
      </Tag>
      <Text type="secondary">Puedes consultar la agenda, pero no crear ni modificar eventos.</Text>
    </Space>
  );
}
