import { useEffect, useRef } from 'react';
import type { ObservationWidgetConfig, ObservationWidgetHandle } from './types';

// La clave de escritura se llama `projectKey` y no `key` porque `key` es una prop reservada de React:
// React la consume como clave de reconciliación y nunca llegaría al componente.
export type ObservationWidgetProps = Omit<ObservationWidgetConfig, 'key'> & {
  projectKey: string;
  enabled?: boolean;
};

/** Componente fino para apps React (y para QA Tracker): monta el cargador y lo destruye al desmontar. */
export default function ObservationWidget({
  enabled = true,
  projectKey,
  reporter,
  getContext,
  ...config
}: ObservationWidgetProps) {
  const handleRef = useRef<ObservationWidgetHandle | null>(null);
  const reporterRef = useRef(reporter);
  const getContextRef = useRef(getContext);
  reporterRef.current = reporter;
  getContextRef.current = getContext;

  const shortcutsKey = JSON.stringify(config.shortcuts ?? null);
  const offsetKey = `${config.offset?.bottom ?? ''}:${config.offset?.side ?? ''}`;
  const appKey = `${config.app.name}|${config.app.version ?? ''}|${config.app.environment ?? ''}`;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let handle: ObservationWidgetHandle | null = null;
    void import('./loader').then(({ initObservaciones }) => {
      if (cancelled) return;
      handle = initObservaciones({
        ...config,
        key: projectKey,
        reporter: reporterRef.current,
        getContext: () => getContextRef.current?.(),
      });
      handleRef.current = handle;
    });
    return () => {
      cancelled = true;
      handle?.destroy();
      handleRef.current = null;
    };
    // `config` se reconstruye en cada render: se listan solo sus valores primitivos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enabled,
    config.apiUrl,
    projectKey,
    config.widgetUrl,
    config.lang,
    config.profile,
    config.position,
    config.redactPathIds,
    shortcutsKey,
    offsetKey,
    appKey,
  ]);

  useEffect(() => {
    handleRef.current?.setReporter(reporter ?? null);
  }, [reporter?.name, reporter?.email, reporter?.externalId]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
