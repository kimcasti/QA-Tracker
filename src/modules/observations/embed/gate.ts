/**
 * Decisión pura (sin DOM) de si el botón del widget se muestra, según la respuesta de configuración.
 * Mientras llega (máx. 3 s) el widget está «pendiente»: ni visible ni enfocable; una petición de abrir se aplaza.
 */
import type { WidgetConfigOutcome } from './submit';

export type GateState = 'pending' | 'visible' | 'rejected';

export interface GateDecision {
  /** El widget debe mostrarse (ok o desconocido). */
  visible: boolean;
  /** Valor final de `recordingEnabled` (ya cruzado con el soporte del navegador). */
  recordingEnabled: boolean;
  /** Sesiones UAT en el widget: true solo si la configuración fue `ok` y lo trae a true. */
  uatEnabled: boolean;
  /** Alguien pidió abrir mientras se esperaba: abrir ahora. */
  openNow: boolean;
}

export type OpenRequest = 'now' | 'deferred' | 'ignored';

export interface VisibilityGate {
  readonly state: GateState;
  /** `now` si ya es visible, `deferred` si se abrirá al resolver, `ignored` si fue rechazado. */
  requestOpen(): OpenRequest;
  resolve(outcome: WidgetConfigOutcome, recordingSupported: boolean): GateDecision;
}

export function createVisibilityGate(): VisibilityGate {
  let state: GateState = 'pending';
  let openWanted = false;
  return {
    get state() {
      return state;
    },
    requestOpen() {
      if (state === 'visible') return 'now';
      if (state === 'rejected') return 'ignored';
      openWanted = true;
      return 'deferred';
    },
    resolve(outcome, recordingSupported) {
      if (state !== 'pending') return { visible: state === 'visible', recordingEnabled: false, uatEnabled: false, openNow: false };
      if (outcome.status === 'rejected') {
        state = 'rejected';
        openWanted = false;
        return { visible: false, recordingEnabled: false, uatEnabled: false, openNow: false };
      }
      state = 'visible';
      const openNow = openWanted;
      openWanted = false;
      return {
        visible: true,
        recordingEnabled: outcome.status === 'ok' && outcome.recordingEnabled && recordingSupported,
        uatEnabled: outcome.status === 'ok' && outcome.uatEnabled,
        openNow,
      };
    },
  };
}

/** Texto del único aviso de consola cuando el servidor rechaza el widget. */
export function rejectionWarning(reason: 'key' | 'origin', origin: string): string {
  return reason === 'key'
    ? '[qa-observaciones] No se muestra el widget: la clave es inválida o está revocada (el servidor respondió 401). Genera o copia de nuevo la clave en Observaciones → Conectar aplicación.'
    : `[qa-observaciones] No se muestra el widget: el dominio ${origin} no está autorizado (el servidor respondió 403). Añádelo a OBSERVATION_WIDGET_ORIGINS en la API.`;
}
