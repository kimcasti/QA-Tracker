import { Button } from 'antd';
import { QuestionCircleOutlined, RocketOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GuideModal } from './GuideModal';
import { getBrowserGuideStorage, guideStorageKey, markGuideSeen, type ProductGuide } from './guides';
import { getSettingsSectionGuide, pickAutoOpenGuide } from './settingsGuides';
import type { SettingsSectionKey } from './settingsSections';
import { projectSetupGuide } from './projectSetupGuide';
import { useCurrentUserId } from './useCurrentUserId';

/**
 * Botones de ayuda de Configuración: la guía de la sección abierta y los primeros pasos.
 * Un solo modal a la vez. La primera visita abre los primeros pasos; la guía de cada sección
 * se abre sola después, la primera vez que se visita.
 */
export function SettingsGuideControls({ section }: { section: SettingsSectionKey }) {
  const { t } = useTranslation();
  const userId = useCurrentUserId();
  const [openGuide, setOpenGuide] = useState<ProductGuide | null>(null);

  useEffect(() => {
    const pick = pickAutoOpenGuide({ section, userId });
    if (pick) setOpenGuide(current => current ?? pick);
  }, [section, userId]);

  const handleClose = () => {
    if (openGuide && userId) markGuideSeen(getBrowserGuideStorage(), guideStorageKey(openGuide, userId));
    setOpenGuide(null);
  };

  return (
    <>
      <Button className="!h-11 rounded-lg px-4" icon={<QuestionCircleOutlined />} onClick={() => setOpenGuide(getSettingsSectionGuide(section))}>
        {t('settings.guides.how_it_works')}
      </Button>
      <Button type="text" className="!h-11 px-3" icon={<RocketOutlined />} onClick={() => setOpenGuide(projectSetupGuide)}>
        {t('settings.guides.first_steps')}
      </Button>
      {openGuide ? <GuideModal guide={openGuide} open onClose={handleClose} /> : null}
    </>
  );
}
