/**
 * Cargador del widget "Enviar comentario". TypeScript puro, sin dependencias.
 * Pinta el botón y el panel dentro de un Shadow DOM propio, recoge el contexto,
 * captura la pantalla, guarda el borrador y envía la observación con `fetch`.
 */
import {
  captureWithFallback,
  CaptureFailure,
  isCaptureSupported,
  withActivationFallback,
  type CaptureHooks,
  type CreateNotice,
  type FallbackTexts,
} from './capture';
import { CAPTURED_FIELDS, collectContext, readEnv, resolveRoute } from './collectContext';
import { createLoadingWatch, LOADING_IMAGE, type LoadingState } from './loadingWatch';
import { hostMessages } from './messages';
import {
  BUTTON_DRAWER_GAP,
  clampDrawerWidth,
  clampPoint,
  defaultAnchored,
  drawerWidthBounds,
  DRAWER_DEFAULT_WIDTH,
  exceedsDragThreshold,
  fromAnchored,
  MOBILE_MAX_WIDTH,
  resolveButtonPoint,
  toAnchored,
  type AnchoredPosition,
  type Point,
  type Size,
} from './placement';
import {
  envelope,
  isIframeToHostMessage,
  type CapturedFieldView,
  type HostToIframeMessage,
} from './protocol';
import { createVisibilityGate, rejectionWarning } from './gate';
import { isRecordingSupported, recordScreen, type RecordHooks } from './record';
import { resolveShortcuts } from './shortcuts';
import { createDraftStore, createUiStore } from './storage';
import { buildSubmitPayload, fetchWidgetConfig, submitObservation } from './submit';
import { createTrail } from './trail';
import type { ObservationReporter, ObservationWidgetConfig, ObservationWidgetHandle } from './types';
import { validateConfig } from './validate';

const HOST_Z_INDEX = 2147483000;
const POLL_MS = 1000;
const KEY_STEP_PX = 16;

const ICON_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6"/><path d="M9 10h6"/></svg>';

const NOOP_HANDLE: ObservationWidgetHandle = {
  open() {},
  close() {},
  setReporter() {},
  setContextProvider() {},
  destroy() {},
};

let activeHandle: ObservationWidgetHandle | null = null;

function viewportSize(): Size {
  const de = document.documentElement;
  return {
    width: de.clientWidth || window.innerWidth,
    height: de.clientHeight || window.innerHeight,
  };
}

function buildCss(): string {
  return `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
.root { --qa-drawer-w: ${DRAWER_DEFAULT_WIDTH}px; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-size: 14px; color: #102a43; }
.root[data-capturing] .btn, .root[data-capturing] .panel, .root[data-capturing] .resizer { visibility: hidden; }
.btn {
  position: fixed; left: 0; top: 0; z-index: ${HOST_Z_INDEX};
  display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 18px 0 14px;
  border: 0; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600; font-size: 14px; color: #fff;
  background: linear-gradient(135deg, #123f68 0%, #17b6d3 100%);
  box-shadow: 0 10px 24px rgba(18, 63, 104, .28);
  touch-action: none; user-select: none; -webkit-user-select: none;
  transition: transform .15s ease, box-shadow .15s ease;
}
.btn:hover { transform: translateY(-1px); box-shadow: 0 14px 28px rgba(18, 63, 104, .34); }
.btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 6px #123f68; }
.root[data-dragging] .btn { cursor: grabbing; transition: none; transform: none; }
.root[data-dragging] iframe, .root[data-resizing] iframe { pointer-events: none; }
.btn::after {
  content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  box-shadow: 0 0 0 0 rgba(23, 182, 211, .55); opacity: 0;
  animation: halo 6s ease-out infinite;
}
.btn[aria-expanded='true']::after { animation: none; }
@keyframes halo {
  0%, 82% { box-shadow: 0 0 0 0 rgba(23, 182, 211, .55); opacity: 0; }
  84% { opacity: 1; }
  100% { box-shadow: 0 0 0 16px rgba(23, 182, 211, 0); opacity: 0; }
}
.btn svg { flex: 0 0 auto; }
.panel {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: ${HOST_Z_INDEX};
  width: var(--qa-drawer-w);
  background: #fff; border-radius: 16px 0 0 16px; overflow: hidden;
  box-shadow: -12px 0 40px rgba(16, 42, 67, .24), 0 0 0 1px rgba(16, 42, 67, .08);
  animation: enter .18s ease-out;
}
@keyframes enter { from { opacity: 0; transform: translateX(32px); } to { opacity: 1; transform: none; } }
.root[data-resizing] .panel { animation: none; transition: none; }
.resizer {
  position: absolute; left: 0; top: 0; bottom: 0; z-index: 2; width: 10px;
  cursor: ew-resize; touch-action: none; outline: none;
}
.resizer::before {
  content: ''; position: absolute; left: 3px; top: 50%; width: 4px; height: 40px; margin-top: -20px;
  border-radius: 999px; background: rgba(16, 42, 67, .22); transition: background .15s ease, height .15s ease;
}
.resizer:hover::before, .resizer:focus-visible::before, .root[data-resizing] .resizer::before { background: #17b6d3; height: 56px; margin-top: -28px; }
.resizer:focus-visible::before { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #123f68; }
.root[data-expanded] .btn, .root[data-expanded] .resizer { display: none; }
.root[data-expanded] .panel {
  top: 16px; left: 16px; right: 16px; bottom: 16px; width: auto; border-radius: 16px;
}
.panel iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.loading {
  position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 12px; padding: 24px; text-align: center; background: #fff;
}
.loading img { width: ${LOADING_IMAGE.width}px; height: ${LOADING_IMAGE.height}px; opacity: 0; transition: opacity .2s ease; animation: float 2.4s ease-in-out infinite; }
.loading img[data-loaded] { opacity: 1; }
@keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
.loading .spinner {
  width: 32px; height: 32px; border-radius: 50%; border: 3px solid #d9e5ef; border-top-color: #17b6d3;
  animation: spin .8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.loading p { margin: 0; line-height: 1.4; font-size: 14px; color: #486581; }
.loading button {
  font: inherit; font-weight: 600; padding: 8px 14px; border-radius: 10px; cursor: pointer;
  border: 1px solid #d9e5ef; background: #fff; color: #102a43;
}
.loading button:focus-visible { outline: 3px solid #17b6d3; outline-offset: 2px; }
.rec {
  position: fixed; left: 0; top: 0; z-index: ${HOST_Z_INDEX + 1};
  display: inline-flex; align-items: center; gap: 10px; height: 48px; padding: 0 7px 0 16px;
  border-radius: 999px; background: #fff; color: #102a43; font-weight: 600; white-space: nowrap;
  box-shadow: 0 10px 24px rgba(16, 42, 67, .3), 0 0 0 1px rgba(16, 42, 67, .12);
}
.rec .dot { width: 10px; height: 10px; border-radius: 50%; background: #d92d20; animation: recpulse 1s ease-in-out infinite; }
@keyframes recpulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
.rec button {
  font: inherit; font-weight: 600; height: 34px; padding: 0 14px; border: 0; border-radius: 999px;
  cursor: pointer; color: #fff; background: #123f68;
}
.rec button:focus-visible { outline: 3px solid #17b6d3; outline-offset: 2px; }
.notice {
  position: fixed; right: 24px; bottom: 24px; z-index: ${HOST_Z_INDEX + 1};
  max-width: min(360px, calc(100vw - 48px)); padding: 14px; border-radius: 14px; background: #fff;
  box-shadow: 0 18px 48px rgba(16, 42, 67, .3), 0 0 0 1px rgba(16, 42, 67, .1);
}
.notice p { margin: 0 0 10px; line-height: 1.4; }
.notice .row { display: flex; gap: 8px; }
.notice button {
  font: inherit; font-weight: 600; padding: 8px 14px; border-radius: 10px; cursor: pointer;
  border: 1px solid #d9e5ef; background: #fff; color: #102a43;
}
.notice button.primary { border-color: transparent; color: #fff; background: #123f68; }
.notice button:focus-visible { outline: 3px solid #17b6d3; outline-offset: 2px; }
@media (max-width: ${MOBILE_MAX_WIDTH}px) {
  .btn { padding: 0; width: 48px; justify-content: center; }
  .btn .label { display: none; }
  .root[data-open] .btn { display: none; }
  .resizer { display: none; }
  .panel, .root[data-expanded] .panel { inset: 0; width: 100%; height: 100%; height: 100dvh; border-radius: 0; box-shadow: none; }
}
@media (prefers-reduced-motion: reduce) {
  .btn, .btn::after, .panel, .resizer::before, .rec .dot, .loading img, .loading .spinner { animation: none !important; transition: none !important; }
}
`;
}

export function initObservaciones(input: ObservationWidgetConfig): ObservationWidgetHandle {
  activeHandle?.destroy();
  activeHandle = null;

  const validation = validateConfig(input);
  if ('reason' in validation) {
    console.warn(`[qa-observaciones] No se montó el widget: ${validation.reason}.`);
    return NOOP_HANDLE;
  }
  if (typeof document === 'undefined' || !document.body) {
    console.warn('[qa-observaciones] No se montó el widget: el documento aún no está listo.');
    return NOOP_HANDLE;
  }

  const config = validation.config;
  const widgetOrigin = validation.widgetOrigin;
  const lang = config.lang ?? 'es';
  const texts = hostMessages(lang);
  const store = createDraftStore(config.key);
  const uiStore = createUiStore();
  const savedUi = uiStore.load();
  const trail = createTrail();
  const captureSupported = isCaptureSupported();

  let reporterOverride: ObservationReporter | null = config.reporter ?? null;
  let contextProvider = config.getContext;
  let iframe: HTMLIFrameElement | null = null;
  let iframeReady = false;
  let isOpen = false;
  let destroyed = false;
  let mediaBusy = false; // captura o grabación en curso (no pueden ir a la vez)
  let recordingEnabled = false;
  let uatEnabled = false;
  const gate = createVisibilityGate();
  const configAbort = new AbortController();
  let stopRecording: (() => void) | null = null;

  // ---- DOM ----
  const host = document.createElement('div');
  host.setAttribute('data-qa-observaciones', '');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = buildCss();
  const root = document.createElement('div');
  root.className = 'root';
  root.hidden = true; // ni visible ni enfocable hasta que el servidor reconozca el dominio y la clave

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  button.title = texts.buttonTitle;
  button.setAttribute('aria-label', texts.button);
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'qa-observaciones-panel');
  button.setAttribute('aria-haspopup', 'dialog');
  button.insertAdjacentHTML('afterbegin', ICON_SVG); // constante estática
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = texts.button;
  button.appendChild(label);

  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.id = 'qa-observaciones-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-label', texts.panelTitle);
  panel.hidden = true;

  const resizer = document.createElement('div');
  resizer.className = 'resizer';
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', texts.resizeHandle);
  resizer.tabIndex = 0;
  panel.appendChild(resizer);

  // Cubre el iframe mientras descarga el formulario (entre su creación y el `ready`).
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.hidden = true;
  loading.setAttribute('role', 'status');
  loading.setAttribute('aria-live', 'polite');
  const loadingImage = document.createElement('img');
  loadingImage.alt = '';
  loadingImage.setAttribute('aria-hidden', 'true');
  loadingImage.decoding = 'async';
  loadingImage.draggable = false;
  loadingImage.referrerPolicy = 'no-referrer'; // no revelar la URL de la aplicación anfitriona
  loadingImage.width = LOADING_IMAGE.width;
  loadingImage.height = LOADING_IMAGE.height;
  const loadingSpinner = document.createElement('span'); // respaldo si la imagen no carga
  loadingSpinner.className = 'spinner';
  loadingSpinner.setAttribute('aria-hidden', 'true');
  const loadingText = document.createElement('p');
  const loadingClose = document.createElement('button');
  loadingClose.type = 'button';
  loadingClose.textContent = texts.close;
  loading.append(loadingImage, loadingSpinner, loadingText, loadingClose);
  panel.appendChild(loading);

  // Indicador de grabación: solo visible mientras se graba (no lo oculta `data-capturing`).
  const rec = document.createElement('div');
  rec.className = 'rec';
  rec.hidden = true;
  const recDot = document.createElement('span');
  recDot.className = 'dot';
  recDot.setAttribute('aria-hidden', 'true');
  const recText = document.createElement('span');
  recText.setAttribute('role', 'status');
  recText.setAttribute('aria-live', 'polite');
  const recStop = document.createElement('button');
  recStop.type = 'button';
  recStop.textContent = texts.recordingStop;
  rec.append(recDot, recText, recStop);

  root.append(button, panel, rec);
  shadow.append(style, root);
  document.body.appendChild(host);

  // ---- Colocación: ancho del drawer y posición del botón ----
  let preferredWidth = savedUi.drawerWidth ?? DRAWER_DEFAULT_WIDTH;
  let liveWidth: number | null = null; // ancho provisional mientras se arrastra el asa
  let anchored: AnchoredPosition =
    savedUi.button ??
    defaultAnchored(config.position ?? 'bottom-right', {
      bottom: config.offset?.bottom ?? 24,
      side: config.offset?.side ?? 24,
    });
  let buttonPoint: Point = { left: 0, top: 0 };
  let lastButtonSize: Size = { width: 0, height: 0 };
  let buttonDragging = false;
  let suppressClick = false;

  const mobileQuery = typeof window.matchMedia === 'function' ? window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`) : null;
  const isMobile = () => (mobileQuery ? mobileQuery.matches : viewportSize().width <= MOBILE_MAX_WIDTH);
  const isExpanded = () => root.hasAttribute('data-expanded');
  const effectiveWidth = () => clampDrawerWidth(liveWidth ?? preferredWidth, viewportSize().width);
  const reservedRight = () => (isOpen && !isMobile() && !isExpanded() ? effectiveWidth() + BUTTON_DRAWER_GAP : 0);

  function measureButton(): Size {
    const rect = button.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) lastButtonSize = { width: rect.width, height: rect.height };
    return lastButtonSize;
  }

  function setButtonPoint(point: Point) {
    buttonPoint = point;
    button.style.left = `${point.left}px`;
    button.style.top = `${point.top}px`;
  }

  function updateButton() {
    if (buttonDragging) return;
    setButtonPoint(resolveButtonPoint(anchored, measureButton(), viewportSize(), reservedRight()));
  }

  function applyWidth() {
    const width = effectiveWidth();
    const bounds = drawerWidthBounds(viewportSize().width);
    root.style.setProperty('--qa-drawer-w', `${width}px`);
    resizer.setAttribute('aria-valuemin', String(bounds.min));
    resizer.setAttribute('aria-valuemax', String(bounds.max));
    resizer.setAttribute('aria-valuenow', String(width));
    updateButton();
  }

  const capturePointer = (el: HTMLElement, id: number) => {
    try {
      el.setPointerCapture(id);
    } catch {
      // el puntero ya no está activo
    }
  };
  const releasePointer = (el: HTMLElement, id: number) => {
    try {
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    } catch {
      // ignorar
    }
  };

  // Asa de redimensionado
  let resizePointerId: number | null = null;
  let resizeMoved = false;
  const commitWidth = (width: number) => {
    preferredWidth = clampDrawerWidth(width, viewportSize().width);
    uiStore.saveDrawerWidth(preferredWidth);
    applyWidth();
  };
  resizer.addEventListener('pointerdown', event => {
    if (event.button !== 0 || resizePointerId !== null) return;
    event.preventDefault(); // evita seleccionar texto de la página anfitriona
    resizePointerId = event.pointerId;
    resizeMoved = false;
    capturePointer(resizer, event.pointerId);
    root.setAttribute('data-resizing', '');
  });
  resizer.addEventListener('pointermove', event => {
    if (event.pointerId !== resizePointerId) return;
    resizeMoved = true;
    liveWidth = viewportSize().width - event.clientX;
    applyWidth();
  });
  const endResize = (event: PointerEvent, commit: boolean) => {
    if (event.pointerId !== resizePointerId) return;
    resizePointerId = null;
    releasePointer(resizer, event.pointerId);
    root.removeAttribute('data-resizing');
    const finalWidth = liveWidth;
    liveWidth = null;
    if (commit && resizeMoved && finalWidth !== null) commitWidth(finalWidth);
    else applyWidth();
  };
  resizer.addEventListener('pointerup', event => endResize(event, true));
  resizer.addEventListener('pointercancel', event => endResize(event, false));
  resizer.addEventListener('dblclick', () => commitWidth(DRAWER_DEFAULT_WIDTH));
  resizer.addEventListener('keydown', event => {
    const bounds = drawerWidthBounds(viewportSize().width);
    const current = effectiveWidth();
    let next: number | null = null;
    if (event.key === 'ArrowLeft') next = current + KEY_STEP_PX;
    else if (event.key === 'ArrowRight') next = current - KEY_STEP_PX;
    else if (event.key === 'Home') next = bounds.max;
    else if (event.key === 'End') next = bounds.min;
    if (next === null) return;
    event.preventDefault();
    commitWidth(next);
  });

  // Botón arrastrable
  let dragStart: { id: number; x: number; y: number; origin: Point } | null = null;
  const finishButtonDrag = (event: PointerEvent) => {
    releasePointer(button, event.pointerId);
    dragStart = null;
    buttonDragging = false;
    root.removeAttribute('data-dragging');
  };
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragStart = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: buttonPoint };
    // Sin preventDefault (no rompe foco ni clic). La captura asegura que todo el gesto llegue al botón.
    capturePointer(button, event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (!dragStart || event.pointerId !== dragStart.id) return;
    if (!buttonDragging && event.pointerType === 'mouse' && (event.buttons & 1) === 0) {
      // Gesto colgado (el botón se soltó sin que llegara pointerup): se descarta.
      releasePointer(button, event.pointerId);
      dragStart = null;
      return;
    }
    const dx = event.clientX - dragStart.x;
    const dy = event.clientY - dragStart.y;
    if (!buttonDragging) {
      if (!exceedsDragThreshold(dx, dy)) return;
      buttonDragging = true;
      root.setAttribute('data-dragging', '');
    }
    setButtonPoint(
      clampPoint(
        { left: dragStart.origin.left + dx, top: dragStart.origin.top + dy },
        measureButton(),
        viewportSize(),
        reservedRight(),
      ),
    );
  });
  button.addEventListener('pointerup', event => {
    if (!dragStart || event.pointerId !== dragStart.id) return;
    const wasDragging = buttonDragging;
    finishButtonDrag(event);
    if (!wasDragging) return;
    anchored = toAnchored(buttonPoint, measureButton(), viewportSize());
    uiStore.saveButton(anchored);
    suppressClick = true;
    setTimeout(() => {
      suppressClick = false;
    }, 0);
  });
  button.addEventListener('pointercancel', event => {
    if (!dragStart || event.pointerId !== dragStart.id) return;
    finishButtonDrag(event);
    updateButton();
  });
  button.addEventListener('lostpointercapture', event => {
    if (!dragStart || event.pointerId !== dragStart.id) return;
    const wasDragging = buttonDragging;
    finishButtonDrag(event);
    if (wasDragging) updateButton(); // tratado como pointercancel: vuelve a la posición previa, sin guardar
  });
  button.addEventListener('keydown', event => {
    if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -KEY_STEP_PX;
    else if (event.key === 'ArrowRight') dx = KEY_STEP_PX;
    else if (event.key === 'ArrowUp') dy = -KEY_STEP_PX;
    else if (event.key === 'ArrowDown') dy = KEY_STEP_PX;
    else return;
    event.preventDefault();
    const size = measureButton();
    const moved = clampPoint(
      { left: buttonPoint.left + dx, top: buttonPoint.top + dy },
      size,
      viewportSize(),
      reservedRight(),
    );
    anchored = toAnchored(moved, size, viewportSize());
    uiStore.saveButton(anchored);
    updateButton();
  });

  const onWindowResize = () => {
    if (!destroyed) applyWidth();
  };
  window.addEventListener('resize', onWindowResize);
  applyWidth();

  // ---- Contexto ----
  const collectCfg = () => ({
    app: config.app,
    redactPathIds: config.redactPathIds,
    getModule: config.getModule,
    getContext: contextProvider,
  });
  const currentContext = () => collectContext(collectCfg(), readEnv(), trail);

  const trackRoute = (): boolean => {
    const env = readEnv();
    return trail.visit(resolveRoute(env).path, env.nowMs);
  };
  trackRoute();

  // Decisión: no se parchea `history` (no invasivo). Se escuchan popstate/hashchange y, como
  // pushState no dispara eventos, se comprueba la ruta cada segundo mientras la pestaña es visible.
  const onRouteSignal = () => {
    if (destroyed) return;
    if (trackRoute() && isOpen && iframeReady) post({ ...envelope('context'), context: currentContext(), reporter: effectiveReporter() });
  };
  const pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') onRouteSignal();
  }, POLL_MS);
  window.addEventListener('popstate', onRouteSignal);
  window.addEventListener('hashchange', onRouteSignal);

  // ---- Comunicación ----
  function post(message: HostToIframeMessage) {
    iframe?.contentWindow?.postMessage(message, widgetOrigin);
  }

  function effectiveReporter(): ObservationReporter | null {
    if (reporterOverride && (reporterOverride.name || reporterOverride.email || reporterOverride.externalId)) {
      return reporterOverride;
    }
    return store.loadReporter();
  }

  const capturedFields = (): CapturedFieldView[] =>
    CAPTURED_FIELDS.map(f => ({ id: f.id, label: f.label[lang], description: f.description[lang] }));

  function sendInit() {
    post({
      ...envelope('init'),
      lang,
      appName: config.app.name,
      profile: config.profile ?? 'general',
      shortcuts: resolveShortcuts(config.profile ?? 'general', lang, config.shortcuts),
      reporter: effectiveReporter(),
      draft: store.load(),
      context: currentContext(),
      capturedFields: capturedFields(),
      captureSupported,
      recordingEnabled,
      uatEnabled,
    });
  }

  let loadingState: LoadingState = 'done';
  let loadingImageFailed = false; // p. ej. una CSP `img-src` estricta en la aplicación anfitriona
  const renderLoadingIcon = () => {
    loadingImage.hidden = loadingState === 'slow' || loadingImageFailed;
    loadingSpinner.hidden = loadingState === 'slow' || !loadingImageFailed;
  };
  loadingImage.addEventListener('load', () => loadingImage.setAttribute('data-loaded', ''));
  loadingImage.addEventListener('error', () => {
    loadingImageFailed = true;
    renderLoadingIcon();
  });
  const loadingWatch = createLoadingWatch(state => {
    loadingState = state;
    // Si el foco estaba en «Cerrar» cuando llega el formulario, pasa al iframe en vez de perderse.
    const hadFocus = shadow.activeElement === loadingClose;
    loading.hidden = state === 'done';
    renderLoadingIcon();
    loadingClose.hidden = state !== 'slow';
    loadingText.textContent = state === 'slow' ? texts.loadingSlow : texts.loading;
    if (state === 'done' && hadFocus) iframe?.focus();
  });
  loadingClose.addEventListener('click', () => close());

  function ensureIframe() {
    if (iframe) return;
    iframe = document.createElement('iframe');
    iframe.title = texts.panelTitle;
    iframe.setAttribute('allow', 'microphone');
    iframe.src = `${widgetOrigin}/widget.html`;
    panel.appendChild(iframe);
    // Un reintento no hereda el fallo de imagen anterior; si ya había cargado, sigue visible.
    loadingImageFailed = false;
    if (!(loadingImage.complete && loadingImage.naturalWidth > 0)) loadingImage.removeAttribute('data-loaded');
    loadingImage.src = `${widgetOrigin}${LOADING_IMAGE.path}`; // solo se descarga si alguien abre el panel
    loadingWatch.start();
  }

  /** Tira un iframe que no llegó a cargar, para que la siguiente apertura lo intente de nuevo. */
  function discardIframe() {
    iframe?.remove();
    iframe = null;
    iframeReady = false;
    loadingWatch.reset();
  }

  const captureHooks: CaptureHooks = {
    hideUi: () => root.setAttribute('data-capturing', ''),
    showUi: () => root.removeAttribute('data-capturing'),
  };

  const createNotice: CreateNotice = (rootShadow, t, onClick, onCancel) => {
    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.setAttribute('role', 'alert');
    const p = document.createElement('p');
    p.textContent = t.message;
    const row = document.createElement('div');
    row.className = 'row';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'primary';
    go.textContent = t.button;
    go.addEventListener('click', onClick);
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = texts.cancel;
    cancel.addEventListener('click', onCancel);
    row.append(go, cancel);
    notice.append(p, row);
    void rootShadow;
    root.appendChild(notice);
    go.focus();
    return () => notice.remove();
  };

  function placeRecIndicator() {
    rec.hidden = false;
    const rect = rec.getBoundingClientRect();
    const size: Size = { width: rect.width, height: rect.height };
    // Misma esquina y distancia que el botón flotante.
    const point = clampPoint(fromAnchored(anchored, size, viewportSize()), size, viewportSize(), 0);
    rec.style.left = `${point.left}px`;
    rec.style.top = `${point.top}px`;
  }

  let lastRecSeconds = -1;
  const recordHooks: RecordHooks = {
    ...captureHooks,
    onStart(stop) {
      stopRecording = stop;
      lastRecSeconds = -1;
      placeRecIndicator();
    },
    onTick(seconds) {
      if (seconds === lastRecSeconds) return; // el lector de pantalla solo anuncia cada cambio
      lastRecSeconds = seconds;
      recText.textContent = `${texts.recordingLabel} ${seconds}`;
      placeRecIndicator();
    },
    onEnd() {
      stopRecording = null;
      rec.hidden = true;
    },
  };
  recStop.addEventListener('click', () => stopRecording?.());

  async function handleRecord() {
    if (mediaBusy) return;
    mediaBusy = true;
    try {
      if (!recordingEnabled) throw new CaptureFailure('unsupported');
      const dataUrl = await withActivationFallback(
        () => recordScreen(recordHooks),
        shadow,
        { message: texts.recordNotice, button: texts.recordNow },
        createNotice,
      );
      post({ ...envelope('record-result'), dataUrl });
    } catch (error) {
      const kind = error instanceof CaptureFailure && error.kind !== 'activation' ? error.kind : 'failed';
      post({ ...envelope('record-result'), error: kind });
    } finally {
      mediaBusy = false;
    }
  }

  async function handleCapture() {
    if (mediaBusy) return;
    mediaBusy = true;
    try {
      const dataUrl = await captureWithFallback(
        captureHooks,
        shadow,
        { message: texts.captureNotice, button: texts.captureNow },
        createNotice,
      );
      post({ ...envelope('capture-result'), dataUrl });
    } catch (error) {
      const kind =
        error instanceof CaptureFailure && error.kind !== 'activation' && error.kind !== 'too_large' ? error.kind : 'failed';
      post({ ...envelope('capture-result'), error: kind });
    } finally {
      mediaBusy = false;
    }
  }

  async function handleSubmit(form: Parameters<typeof buildSubmitPayload>[0]) {
    const payload = buildSubmitPayload(form, currentContext(), effectiveReporter()?.externalId);
    const outcome = await submitObservation(config, payload);
    if (outcome.ok) {
      store.clear();
      if (!reporterOverride) store.saveReporter(payload.reporterName, payload.reporterEmail);
    }
    post({ ...envelope('submit-result'), ...outcome });
  }

  const onMessage = (event: MessageEvent) => {
    if (destroyed || !iframe) return;
    if (event.origin !== widgetOrigin || event.source !== iframe.contentWindow) return;
    const data: unknown = event.data;
    if (!isIframeToHostMessage(data)) return;
    switch (data.type) {
      case 'ready':
        iframeReady = true;
        loadingWatch.ready();
        sendInit();
        if (isOpen) post(envelope('opened'));
        break;
      case 'draft':
        store.save(data.draft);
        break;
      case 'capture-request':
        void handleCapture();
        break;
      case 'record-request':
        void handleRecord();
        break;
      case 'submit':
        void handleSubmit(data.form);
        break;
      case 'close':
        close();
        break;
      case 'layout':
        if (data.mode === 'expanded' && isOpen) root.setAttribute('data-expanded', '');
        else root.removeAttribute('data-expanded');
        updateButton();
        break;
    }
  };
  window.addEventListener('message', onMessage);

  // ---- Abrir / cerrar ----
  function open() {
    if (destroyed || isOpen) return;
    isOpen = true;
    panel.hidden = false;
    root.setAttribute('data-open', '');
    button.setAttribute('aria-expanded', 'true');
    applyWidth();
    const firstTime = !iframe;
    ensureIframe();
    if (!firstTime && iframeReady) {
      post({ ...envelope('context'), context: currentContext(), reporter: effectiveReporter() });
      post(envelope('opened'));
    }
    iframe?.focus();
  }

  function close() {
    if (destroyed || !isOpen) return;
    isOpen = false;
    panel.hidden = true;
    if (loadingState === 'slow') discardIframe();
    root.removeAttribute('data-expanded');
    root.removeAttribute('data-open');
    button.setAttribute('aria-expanded', 'false');
    updateButton();
    button.focus();
  }

  // El panel solo se cierra con «Cerrar» (mensaje `close` del iframe) o por la API; aquí abre o da el foco.
  // Abrir pasa siempre por la compuerta: pendiente = se abre al resolver; rechazado = no hace nada.
  const requestOpen = () => {
    if (destroyed) return;
    if (gate.requestOpen() === 'now') open();
  };
  const openOrFocus = () => (isOpen ? iframe?.focus() : requestOpen());
  button.addEventListener('click', () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    openOrFocus();
  });
  const onKeydown = (event: KeyboardEvent) => {
    if (event.altKey && event.shiftKey && event.code === 'KeyO') {
      if (gate.state === 'rejected') return;
      event.preventDefault();
      openOrFocus();
    }
  };
  document.addEventListener('keydown', onKeydown);

  const handle: ObservationWidgetHandle = {
    open: requestOpen,
    close,
    setReporter(r) {
      reporterOverride = r;
      if (iframeReady && isOpen) post({ ...envelope('context'), context: currentContext(), reporter: effectiveReporter() });
    },
    setContextProvider(fn) {
      contextProvider = fn;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      configAbort.abort(); // cancela la consulta de configuración en curso
      stopRecording?.();
      clearInterval(pollTimer);
      loadingWatch.stop();
      window.removeEventListener('popstate', onRouteSignal);
      window.removeEventListener('hashchange', onRouteSignal);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('resize', onWindowResize);
      document.removeEventListener('keydown', onKeydown);
      host.remove();
      if (activeHandle === handle) activeHandle = null;
    },
  };
  activeHandle = handle;

  // Una sola consulta de configuración por carga de página (sin caché entre cargas), lanzada al iniciar.
  // Decide si el botón se muestra; no se reintenta y no se guarda nada en el almacenamiento.
  void fetchWidgetConfig(config, undefined, undefined, configAbort.signal).then(outcome => {
    if (destroyed) return;
    const decision = gate.resolve(outcome, isRecordingSupported());
    if (!decision.visible) {
      if (outcome.status === 'rejected') console.warn(rejectionWarning(outcome.reason, window.location.origin));
      handle.destroy();
      return;
    }
    recordingEnabled = decision.recordingEnabled;
    uatEnabled = decision.uatEnabled;
    root.hidden = false; // aparece sin tomar el foco
    applyWidth();
    if (decision.openNow) open();
  });
  return handle;
}
