/**
 * Cargador del widget "Registrar observación". TypeScript puro, sin dependencias.
 * Pinta el botón y el panel dentro de un Shadow DOM propio, recoge el contexto,
 * captura la pantalla, guarda el borrador y envía la observación con `fetch`.
 */
import { captureWithFallback, CaptureFailure, isCaptureSupported, type CaptureHooks, type FallbackTexts } from './capture';
import { CAPTURED_FIELDS, collectContext, readEnv, resolveRoute } from './collectContext';
import { hostMessages } from './messages';
import {
  envelope,
  isIframeToHostMessage,
  type CapturedFieldView,
  type HostToIframeMessage,
} from './protocol';
import { resolveShortcuts } from './shortcuts';
import { createDraftStore } from './storage';
import { buildSubmitPayload, submitObservation } from './submit';
import { createTrail } from './trail';
import type { ObservationReporter, ObservationWidgetConfig, ObservationWidgetHandle } from './types';
import { validateConfig } from './validate';

const HOST_Z_INDEX = 2147483000;
const POLL_MS = 1000;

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

function buildCss(position: 'bottom-right' | 'bottom-left', bottom: number, side: number): string {
  const sideProp = position === 'bottom-left' ? 'left' : 'right';
  const panelBottom = bottom + 60;
  return `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
.root { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-size: 14px; color: #102a43; }
.root[data-capturing] .btn, .root[data-capturing] .panel { visibility: hidden; }
.btn {
  position: fixed; ${sideProp}: ${side}px; bottom: ${bottom}px; z-index: ${HOST_Z_INDEX};
  display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 18px 0 14px;
  border: 0; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600; font-size: 14px; color: #fff;
  background: linear-gradient(135deg, #123f68 0%, #17b6d3 100%);
  box-shadow: 0 10px 24px rgba(18, 63, 104, .28);
  transition: transform .15s ease, box-shadow .15s ease;
}
.btn:hover { transform: translateY(-1px); box-shadow: 0 14px 28px rgba(18, 63, 104, .34); }
.btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 6px #123f68; }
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
  position: fixed; ${sideProp}: ${side}px; bottom: ${panelBottom}px; z-index: ${HOST_Z_INDEX};
  width: 420px; max-width: calc(100vw - ${side * 2}px);
  height: min(680px, calc(100vh - ${panelBottom + 16}px)); min-height: 320px;
  background: #fff; border-radius: 18px; overflow: hidden;
  box-shadow: 0 18px 48px rgba(16, 42, 67, .28), 0 0 0 1px rgba(16, 42, 67, .08);
  animation: enter .18s ease-out;
}
@keyframes enter { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
.root[data-expanded] .btn { display: none; }
.root[data-expanded] .panel {
  top: 16px; left: 16px; right: 16px; bottom: 16px; width: auto; max-width: none; height: auto; min-height: 0;
}
.panel iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.notice {
  position: fixed; ${sideProp}: ${side}px; bottom: ${panelBottom}px; z-index: ${HOST_Z_INDEX + 1};
  max-width: min(360px, calc(100vw - ${side * 2}px)); padding: 14px; border-radius: 14px; background: #fff;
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
@media (max-width: 479px) {
  .btn { padding: 0; width: 48px; justify-content: center; }
  .btn .label { display: none; }
  .panel, .root[data-expanded] .panel { inset: 0; width: 100%; max-width: none; height: 100%; height: 100dvh; border-radius: 0; box-shadow: none; }
}
@media (prefers-reduced-motion: reduce) {
  .btn, .btn::after, .panel { animation: none !important; transition: none !important; }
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
  const trail = createTrail();
  const captureSupported = isCaptureSupported();

  let reporterOverride: ObservationReporter | null = config.reporter ?? null;
  let contextProvider = config.getContext;
  let iframe: HTMLIFrameElement | null = null;
  let iframeReady = false;
  let isOpen = false;
  let destroyed = false;
  let lastScreenshotBusy = false;

  // ---- DOM ----
  const host = document.createElement('div');
  host.setAttribute('data-qa-observaciones', '');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = buildCss(config.position ?? 'bottom-right', config.offset?.bottom ?? 24, config.offset?.side ?? 24);
  const root = document.createElement('div');
  root.className = 'root';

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

  root.append(button, panel);
  shadow.append(style, root);
  document.body.appendChild(host);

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
    });
  }

  function ensureIframe() {
    if (iframe) return;
    iframe = document.createElement('iframe');
    iframe.title = texts.panelTitle;
    iframe.setAttribute('allow', 'microphone');
    iframe.src = `${widgetOrigin}/widget.html`;
    panel.appendChild(iframe);
  }

  const captureHooks: CaptureHooks = {
    hideUi: () => root.setAttribute('data-capturing', ''),
    showUi: () => root.removeAttribute('data-capturing'),
  };

  function createNotice(rootShadow: ShadowRoot, t: FallbackTexts, onClick: () => void, onCancel: () => void) {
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
  }

  async function handleCapture() {
    if (lastScreenshotBusy) return;
    lastScreenshotBusy = true;
    try {
      const dataUrl = await captureWithFallback(
        captureHooks,
        shadow,
        { message: texts.captureNotice, button: texts.captureNow },
        createNotice,
      );
      post({ ...envelope('capture-result'), dataUrl });
    } catch (error) {
      const kind = error instanceof CaptureFailure && error.kind !== 'activation' ? error.kind : 'failed';
      post({ ...envelope('capture-result'), error: kind });
    } finally {
      lastScreenshotBusy = false;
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
        sendInit();
        if (isOpen) post(envelope('opened'));
        break;
      case 'draft':
        store.save(data.draft);
        break;
      case 'capture-request':
        void handleCapture();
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
        break;
    }
  };
  window.addEventListener('message', onMessage);

  // ---- Abrir / cerrar ----
  function open() {
    if (destroyed || isOpen) return;
    isOpen = true;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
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
    root.removeAttribute('data-expanded');
    button.setAttribute('aria-expanded', 'false');
    button.focus();
  }

  const toggle = () => (isOpen ? close() : open());
  button.addEventListener('click', toggle);
  root.addEventListener('keydown', event => {
    // En modo ampliado (editor de captura abierto) Esc no cierra el panel: así no se pierde la edición.
    if (event.key === 'Escape' && isOpen && !root.hasAttribute('data-expanded')) {
      event.stopPropagation();
      close();
    }
  });
  const onKeydown = (event: KeyboardEvent) => {
    if (event.altKey && event.shiftKey && event.code === 'KeyO') {
      event.preventDefault();
      toggle();
    }
  };
  document.addEventListener('keydown', onKeydown);

  const handle: ObservationWidgetHandle = {
    open,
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
      clearInterval(pollTimer);
      window.removeEventListener('popstate', onRouteSignal);
      window.removeEventListener('hashchange', onRouteSignal);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('keydown', onKeydown);
      host.remove();
      if (activeHandle === handle) activeHandle = null;
    },
  };
  activeHandle = handle;
  return handle;
}
