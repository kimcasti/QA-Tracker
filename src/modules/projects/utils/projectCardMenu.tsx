import type { MenuProps } from 'antd';
import {
  EditOutlined,
  FolderOpenOutlined,
  InboxOutlined,
  InfoCircleOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { ARCHIVE_COPY } from './projectArchive';

/** Opciones del menú «⋮» de una tarjeta de proyecto. */
export function buildProjectCardMenuItems({
  t,
  canViewAbout,
  canEditProject,
  canArchiveProject,
  isArchived,
}: {
  t: (key: string) => string;
  canViewAbout: boolean;
  canEditProject: boolean;
  canArchiveProject: boolean;
  isArchived: boolean;
}): NonNullable<MenuProps['items']> {
  return [
    {
      key: 'open',
      label: t('admin.projects.menuOpen'),
      icon: <FolderOpenOutlined />,
    },
    ...(canViewAbout
      ? [
          {
            key: 'about',
            label: t('admin.projects.menuAbout'),
            icon: <InfoCircleOutlined />,
          },
        ]
      : []),
    ...(canEditProject && !isArchived
      ? [
          {
            key: 'edit',
            label: t('admin.projects.menuEdit'),
            icon: <EditOutlined />,
          },
        ]
      : []),
    ...(canArchiveProject
      ? [
          isArchived
            ? {
                key: 'unarchive',
                label: ARCHIVE_COPY.unarchiveAction,
                icon: <UndoOutlined />,
              }
            : {
                key: 'archive',
                label: ARCHIVE_COPY.archiveAction,
                icon: <InboxOutlined />,
              },
        ]
      : []),
  ];
}
