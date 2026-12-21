import { Button } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calendarGuideStorageKey,
  getBrowserGuideStorage,
  getCalendarGuide,
  markCalendarGuideSeen,
  shouldAutoOpenCalendarGuide,
} from '../utils/calendarGuide';
import { GuideModal } from '../../../components/guides/GuideModal';

/**
 * Botón «¿Cómo funciona?» y su guía. Solo aparece para los roles que tienen guía (hoy, Owner).
 * La primera vez se abre sola; al cerrarla por cualquier vía se recuerda que ya se vio.
 */
export function CalendarGuide({ roleCode, userId }: { roleCode?: string | null; userId?: string | null }) {
  const { t } = useTranslation();
  const guide = getCalendarGuide(roleCode);
  const [open, setOpen] = useState(() =>
    shouldAutoOpenCalendarGuide({ roleCode, userId, storage: getBrowserGuideStorage() }),
  );

  if (!guide) return null;

  const handleClose = () => {
    setOpen(false);
    if (userId) markCalendarGuideSeen(getBrowserGuideStorage(), calendarGuideStorageKey(guide, userId));
  };

  return (
    <>
      <Button className="!h-11 rounded-lg px-4" icon={<QuestionCircleOutlined />} onClick={() => setOpen(true)}>
        {t('workspace.calendar.how_it_works')}
      </Button>
      <GuideModal guide={guide} open={open} onClose={handleClose} />
    </>
  );
}
