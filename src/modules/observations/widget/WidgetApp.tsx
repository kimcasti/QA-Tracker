import { App as AntdApp, ConfigProvider, theme, type ThemeConfig } from 'antd';
import enUS from 'antd/locale/en_US';
import esES from 'antd/locale/es_ES';
import { useEffect, useMemo } from 'react';
import { antdTheme } from '../../../theme/antdTheme';
import { applyQaCssVariables } from '../../../theme/palette';
import ObservationForm from './ObservationForm';
import { widgetMessages } from './messages';
import { useHostBridge } from './useHostBridge';

/**
 * Raíz mínima del iframe: solo lo que necesitan antd y el editor
 * (ConfigProvider con el tema y el idioma de antd, y AntdApp para los mensajes).
 * El editor no requiere i18n, router, sesión ni TanStack Query.
 */
export default function WidgetApp() {
  const bridge = useHostBridge();
  const lang = bridge.init?.lang === 'en' ? 'en' : 'es';
  const t = widgetMessages(lang);

  useEffect(() => {
    applyQaCssVariables();
  }, []);

  const mergedTheme = useMemo<ThemeConfig>(() => ({ ...antdTheme, algorithm: theme.defaultAlgorithm }), []);

  let content;
  if (bridge.standalone) {
    content = <p className="m-0 p-6 text-center text-sm text-slate-600">{t.standalone}</p>;
  } else if (!bridge.init) {
    content = <p className="m-0 p-6 text-center text-sm text-slate-500" role="status">{t.connecting}</p>;
  } else {
    content = <ObservationForm bridge={bridge} />;
  }

  return (
    <ConfigProvider theme={mergedTheme} locale={lang === 'en' ? enUS : esES}>
      <AntdApp className="h-full">
        <div className="h-dvh overflow-hidden">{content}</div>
      </AntdApp>
    </ConfigProvider>
  );
}
