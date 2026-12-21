import React, { useRef, useState } from 'react';
import { Drawer, Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  clampMeetingDrawerWidth,
  getBrowserStorage,
  MEETING_DRAWER_MAX_WIDTH,
  readStoredMeetingDrawerWidth,
  storeMeetingDrawerWidth,
} from './meetingDrawerWidth';

export type MeetingPanelTab = 'listado' | 'formulario';

type MeetingNotesDrawerProps = {
  open: boolean;
  onClose: () => void;
  activeTab: MeetingPanelTab;
  onTabChange: (tab: MeetingPanelTab) => void;
  /** La pestaña del formulario existe para quien puede editar o crear minutas. */
  canEdit: boolean;
  /** Puede crear minutas nuevas (Developer y Designer: crean, pero no editan). */
  canCreate?: boolean;
  /** Hay una minuta existente cargada en el formulario (la etiqueta pasa a «Editar minuta»). */
  isEditing: boolean;
  totalNotes: number;
  listContent: React.ReactNode;
  formContent: React.ReactNode;
};

/**
 * Panel lateral de minutas: pestaña de listado/historial y pestaña de formulario.
 * El contenido llega por props; el estado y los manejadores viven en AboutView.
 */
export function MeetingNotesDrawer({
  open,
  onClose,
  activeTab,
  onTabChange,
  canEdit,
  canCreate = false,
  isEditing,
  totalNotes,
  listContent,
  formContent,
}: MeetingNotesDrawerProps) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(() => readStoredMeetingDrawerWidth(getBrowserStorage()));
  const widthRef = useRef(width);

  const handleResize = (nextWidth: number) => {
    const clamped = clampMeetingDrawerWidth(nextWidth);
    widthRef.current = clamped;
    setWidth(clamped);
  };

  const items = [
    {
      key: 'listado',
      label: (
        <span className="inline-flex items-center gap-2">
          {t('project.about.meeting.notes_tab')}
          <span
            aria-hidden="true"
            className="inline-flex min-w-5 items-center justify-center rounded-full bg-qa-accent-soft px-1.5 text-[11px] font-semibold leading-5 text-qa-primary"
          >
            {totalNotes}
          </span>
          <span className="sr-only">
            , {t('project.about.meeting.notes_count', { count: totalNotes })}
          </span>
        </span>
      ),
      children: listContent,
    },
    ...(canEdit || canCreate
      ? [
          {
            key: 'formulario',
            label: isEditing ? t('project.about.meeting.edit') : t('project.about.meeting.new'),
            children: formContent,
          },
        ]
      : []),
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement="right"
      title={t('project.about.meeting.drawer_title')}
      // rc-drawer solo entiende tamaños numéricos (una expresión `min()` no se interpreta);
      // el tope de 100vw lo pone `styles.wrapper` con `max-width`, que gana al `width` en línea.
      size={width}
      maxSize={MEETING_DRAWER_MAX_WIDTH}
      styles={{ wrapper: { maxWidth: '100vw' } }}
      resizable={{
        onResize: handleResize,
        onResizeEnd: () => storeMeetingDrawerWidth(widthRef.current, getBrowserStorage()),
      }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={key => onTabChange(key as MeetingPanelTab)}
        items={items}
      />
    </Drawer>
  );
}
