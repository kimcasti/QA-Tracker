import { Button } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GuideModal } from './GuideModal';
import {
  getBrowserGuideStorage,
  guideStorageKey,
  markGuideSeen,
  shouldAutoOpenGuide,
  type ProductGuide,
} from './guides';
import { useCurrentUserId } from './useCurrentUserId';

interface GuideLauncherProps {
  guide: ProductGuide;
  /** Texto del botón. */
  text?: string;
  /** Abre la guía sola la primera vez que la persona llega aquí. */
  autoOpen?: boolean;
  className?: string;
}

/**
 * Botón de ayuda que abre una guía. Con `autoOpen` se abre sola la primera vez;
 * al cerrarla por cualquier vía se recuerda que ya se vio.
 */
export function GuideLauncher({ guide, text, autoOpen = false, className }: GuideLauncherProps) {
  const { t } = useTranslation();
  const userId = useCurrentUserId();
  const [open, setOpen] = useState(false);

  // El usuario puede llegar después del primer pintado: se evalúa cuando hay id.
  useEffect(() => {
    if (autoOpen && shouldAutoOpenGuide({ guide, userId })) setOpen(true);
  }, [autoOpen, guide, userId]);

  const handleClose = () => {
    setOpen(false);
    if (userId) markGuideSeen(getBrowserGuideStorage(), guideStorageKey(guide, userId));
  };

  return (
    <>
      <Button className={className ?? '!h-11 rounded-lg px-4'} icon={<QuestionCircleOutlined />} onClick={() => setOpen(true)}>
        {text ?? t('settings.guides.how_it_works')}
      </Button>
      <GuideModal guide={guide} open={open} onClose={handleClose} />
    </>
  );
}
