import React from 'react';
import { Button } from 'antd';
import { DownOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

/** Botón de 44 px con chevron para plegar o desplegar una sección; el contenido se oculta con `hidden`. */
export function SectionToggleButton({
  title,
  open,
  controlsId,
  onToggle,
}: {
  title: string;
  open: boolean;
  controlsId: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      type="text"
      className="!h-11 !w-11 !min-w-11 shrink-0 !p-0"
      aria-expanded={open}
      aria-controls={controlsId}
      aria-label={open ? t('project.about.collapse', { title }) : t('project.about.expand', { title })}
      onClick={onToggle}
      icon={
        <DownOutlined
          aria-hidden="true"
          className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      }
    />
  );
}
