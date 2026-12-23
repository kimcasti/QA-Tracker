import { App as AntdApp, ConfigProvider, theme, type ThemeConfig } from 'antd';
import enUS from 'antd/locale/en_US';
import esES from 'antd/locale/es_ES';
import { useEffect, useMemo, useRef, useState } from 'react';
import { antdTheme } from '../../../theme/antdTheme';
import { applyQaCssVariables } from '../../../theme/palette';
import { LOADING_IMAGE } from '../embed/loadingWatch';
import ObservationForm from './ObservationForm';
import { widgetMessages } from './messages';
import ModeLink from './uat/ModeLink';
import UatPanel from './uat/UatPanel';
import { loadUatToken } from './uat/uatStorage';
import { useModeBridges, type WidgetMode } from './uat/useModeBridges';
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
  const modeBridges = useModeBridges(bridge);
  const uatEnabled = bridge.init?.uatEnabled === true;
  // Modo inicial: «Sesión UAT» si hay un token guardado en este iframe; si no, «Comentario». Solo se consulta con UAT activo.
  const hasStoredSession = useMemo(() => uatEnabled && loadUatToken() !== null, [uatEnabled]);
  const [chosenMode, setChosenMode] = useState<WidgetMode | null>(null);
  const mode: WidgetMode = uatEnabled ? (chosenMode ?? (hasStoredSession ? 'uat' : 'comment')) : 'comment';
  // El panel UAT se monta la primera vez que se muestra y se conserva (oculto) para no perder lo escrito.
  const [uatVisited, setUatVisited] = useState(false);
  useEffect(() => {
    if (mode === 'uat') setUatVisited(true);
  }, [mode]);

  // Al volver al comentario, el foco va al primer campo vacío (el modo UAT mueve el suyo a su título).
  const previousMode = useRef(mode);
  useEffect(() => {
    const wasUat = previousMode.current === 'uat';
    previousMode.current = mode;
    if (mode !== 'comment' || !wasUat) return;
    const timer = setTimeout(() => {
      const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value?.trim();
      const target = !value('observation_reporterName')
        ? 'observation_reporterName'
        : !value('observation_reporterEmail')
          ? 'observation_reporterEmail'
          : 'observation_noteHtml';
      (document.getElementById(target) ?? document.getElementById('observation_noteHtml'))?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [mode]);

  useEffect(() => {
    applyQaCssVariables();
  }, []);

  const mergedTheme = useMemo<ThemeConfig>(() => ({ ...antdTheme, algorithm: theme.defaultAlgorithm }), []);

  let content;
  if (bridge.standalone) {
    content = <p className="m-0 p-6 text-center text-sm text-slate-600">{t.standalone}</p>;
  } else if (!bridge.init) {
    // Mismo aspecto que el indicador del cargador (embed/loader.ts), del que toma el relevo.
    content = (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-white p-6 text-center" role="status">
        <img
          className="animate-[qa-widget-float_2.4s_ease-in-out_infinite] motion-reduce:animate-none"
          src={LOADING_IMAGE.path}
          width={LOADING_IMAGE.width}
          height={LOADING_IMAGE.height}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={event => {
            event.currentTarget.hidden = true;
          }}
        />
        <p className="m-0 text-sm text-[#486581]">{t.connecting}</p>
      </div>
    );
  } else if (!uatEnabled) {
    content = <ObservationForm bridge={bridge} />;
  } else {
    content = (
      <div className="flex h-full flex-col bg-white">
        <div className="relative min-h-0 flex-1">
          <div className={mode === 'comment' ? 'h-full' : 'hidden'}>
            <ObservationForm
              bridge={modeBridges.comment}
              footerExtra={
                <div className="-mb-2 flex justify-center">
                  <ModeLink onClick={() => setChosenMode('uat')}>
                    {loadUatToken() !== null ? t.uat.resumeLink : t.uat.entryLink}
                  </ModeLink>
                </div>
              }
            />
          </div>
          {(mode === 'uat' || uatVisited) && (
            <div className={mode === 'uat' ? 'h-full' : 'hidden'}>
              <UatPanel
                bridge={modeBridges.uat}
                active={mode === 'uat'}
                lang={lang}
                t={t}
                onBack={() => setChosenMode('comment')}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <ConfigProvider theme={mergedTheme} locale={lang === 'en' ? enUS : esES}>
      <AntdApp className="h-full">
        <div className="h-dvh overflow-hidden">{content}</div>
      </AntdApp>
    </ConfigProvider>
  );
}
