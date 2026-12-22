import { useTranslation } from 'react-i18next';
import { Button, Card, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import {
  ASSISTANT_EXTENSION_CARD_ID,
  ASSISTANT_EXTENSION_DOWNLOAD_HREF,
  ASSISTANT_EXTENSION_FILE_NAME,
  ASSISTANT_EXTENSION_VERSION,
} from '../extensionRelease';

// El navegador bloquea los enlaces a estas direcciones: solo se pueden copiar y pegar.
const EXTENSION_PAGES = [
  { browser: 'Chrome', address: 'chrome://extensions' },
  { browser: 'Edge', address: 'edge://extensions' },
];

export function AssistantExtensionCard() {
  const { t } = useTranslation();

  return <Card id={ASSISTANT_EXTENSION_CARD_ID} className="mb-6 scroll-mt-4" styles={{ body: { minWidth: 0 } }}>
    <section aria-labelledby="assistant-extension-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h3 id="assistant-extension-title" className="m-0 text-base font-semibold text-qa-text">{t('settings.assistant.title')}</h3>
            <span className="rounded-full border border-qa-border bg-qa-bg px-3 py-1 text-sm font-medium text-qa-text">{t('settings.assistant.version', { version: ASSISTANT_EXTENSION_VERSION })}</span>
          </div>
          <p className="m-0 text-qa-text">{t('settings.assistant.description')}</p>
        </div>
        <div aria-hidden="true" className="hidden shrink-0 sm:block">
          <BugitoFigure pose="explorando" size={72} animated={false} />
        </div>
      </div>

      <div>
        <Button type="primary" icon={<DownloadOutlined />} href={ASSISTANT_EXTENSION_DOWNLOAD_HREF} download={ASSISTANT_EXTENSION_FILE_NAME} className="!min-h-11 max-sm:!w-full">
          {t('settings.assistant.download')}
        </Button>
      </div>

      <ol className="m-0 list-decimal space-y-3 pl-5 text-qa-text [overflow-wrap:anywhere]">
        <li>{t('settings.assistant.step_unzip')}</li>
        <li>
          {t('settings.assistant.step_developer_mode')}
          <span className="mt-1 flex flex-col">
            {EXTENSION_PAGES.map(({ browser, address }) => <span key={browser} className="flex min-h-11 flex-col items-start justify-center sm:flex-row sm:items-center sm:justify-start sm:gap-x-2">
              <span className="text-qa-secondary">{browser}</span>
              <Typography.Text code copyable={{ text: address, tooltips: [t('settings.assistant.copy_address', { browser }), t('settings.assistant.copied')] }}
                className="[&_.ant-typography-copy]:!inline-flex [&_.ant-typography-copy]:!min-h-11 [&_.ant-typography-copy]:!min-w-11 [&_.ant-typography-copy]:!items-center [&_.ant-typography-copy]:!justify-center">
                {address}
              </Typography.Text>
            </span>)}
          </span>
        </li>
        <li>{t('settings.assistant.step_load')}</li>
        <li>{t('settings.assistant.step_pin')}</li>
      </ol>

      <ul className="m-0 list-none space-y-1 border-t border-qa-border p-0 pt-3 text-sm text-qa-secondary">
        <li>{t('settings.assistant.note_warning')}</li>
        <li>{t('settings.assistant.note_update')}</li>
        <li>{t('settings.assistant.note_browsers')}</li>
      </ul>
    </section>
  </Card>;
}
