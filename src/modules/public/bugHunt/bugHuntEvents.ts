import type { PulgonKind } from './bugHuntConfig';

/** Rectángulo en pantalla (coordenadas de la ventana). */
export type ScreenRect = { left: number; top: number; width: number; height: number };

export type CaptureDetail = {
  id: string;
  kind: PulgonKind;
  /** Dónde estaba el pulgón al atraparlo. */
  rect: ScreenRect;
  rotate: number;
};

type Listener<T> = (detail: T) => void;

function createChannel<T>() {
  const listeners = new Set<Listener<T>>();
  return {
    publish(detail: T) {
      listeners.forEach(listener => listener(detail));
    },
    subscribe(listener: Listener<T>) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Captura → vuelo → acompañante:
 * 1. `HuntBug` publica la captura con el rectángulo del pulgón.
 * 2. `HuntFlight` la escucha, anima el vuelo hacia el ancla del acompañante y, al llegar, publica la llegada.
 * 3. `HuntCompanion` escucha la llegada: salto, «+1» y contador.
 */
const captures = createChannel<CaptureDetail>();
/** La llegada lleva el id del pulgón que acaba de llegar. */
const arrivals = createChannel<string>();

export const publishCapture = captures.publish;
export const subscribeCapture = captures.subscribe;
export const publishArrival = arrivals.publish;
export const subscribeArrival = arrivals.subscribe;

let anchor: (() => ScreenRect | null) | null = null;

/** El acompañante registra aquí cómo medir su figura; `null` al desmontarse. */
export function setCompanionAnchor(measure: (() => ScreenRect | null) | null) {
  anchor = measure;
}

export function getCompanionAnchorRect(): ScreenRect | null {
  return anchor ? anchor() : null;
}
