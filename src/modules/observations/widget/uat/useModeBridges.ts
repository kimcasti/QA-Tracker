import { useEffect, useRef, useState } from 'react';
import type { CaptureOutcome, HostBridge } from '../useHostBridge';

export type WidgetMode = 'comment' | 'uat';

/**
 * Aísla las capturas de pantalla entre los dos modos del panel: el resultado de `capture-result` lo recibe solo el
 * modo que hizo la petición. Cada modo ve su propio `bridge` (mismo contrato que `HostBridge`).
 */
export function useModeBridges(bridge: HostBridge): Record<WidgetMode, HostBridge> {
  const pending = useRef<WidgetMode | null>(null);
  const lastSeq = useRef(0);
  const [routed, setRouted] = useState<Record<WidgetMode, CaptureOutcome | null>>({ comment: null, uat: null });

  useEffect(() => {
    const outcome = bridge.capture;
    if (!outcome || outcome.seq === lastSeq.current) return;
    lastSeq.current = outcome.seq;
    const owner = pending.current;
    pending.current = null;
    if (owner) setRouted(current => ({ ...current, [owner]: outcome }));
  }, [bridge.capture]);

  const forMode = (mode: WidgetMode): HostBridge => ({
    ...bridge,
    capture: routed[mode],
    requestCapture: () => {
      pending.current = mode;
      bridge.requestCapture();
    },
  });

  return { comment: forMode('comment'), uat: forMode('uat') };
}
