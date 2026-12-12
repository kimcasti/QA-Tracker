import { useRef, useState } from 'react';
import { ConfigProvider, message } from 'antd';
import i18n from 'i18next';
import { createRoot } from 'react-dom/client';
import ScreenshotEditor from '../modules/observations/widget/annotate/ScreenshotEditor';
import type { Shape } from '../modules/observations/widget/annotate/types';
import { widgetMessages } from '../modules/observations/widget/messages';
import { antdTheme } from '../theme/antdTheme';
import { fetchImageAsDataUrl, hasImageChanged } from '../utils/evidenceImageEdit';

/**
 * Editor de capturas (el mismo del widget y la extensión) sobre una imagen de las notas de evidencia.
 * Se monta en una raíz de React propia colgada de `document.body`: así queda por encima de Modal/Drawer de antd y
 * los eventos (Escape, clic, teclado) no suben por el árbol de React hasta el modal de evidencia de detrás.
 * El resto del documento queda `inert` mientras está abierto.
 */

const OVERLAY_Z_INDEX = 1100;

type EditorResult = { dataUrl: string; shapes: Shape[] };

type Options = {
  /** `src` actual de la imagen (data URL, https de Cloudinary u otra). */
  src: string;
  /** Guarda la imagen editada con marcas (tubería de imágenes nuevas). Si lanza, el editor sigue abierto con sus marcas. */
  commit: (result: EditorResult) => Promise<void>;
};

function currentLanguage() {
  return String(i18n.language || '').toLowerCase().startsWith('en') ? 'en' : 'es';
}

function Dialog({
  original,
  lang,
  commit,
  close,
}: {
  original: string;
  lang: string;
  commit: (result: EditorResult) => Promise<void>;
  close: () => void;
}) {
  const t = widgetMessages(lang);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [failed, setFailed] = useState<{ key: number; shapes: Shape[] }>({ key: 0, shapes: [] });
  const [error, setError] = useState(false);

  const onSave = async (result: EditorResult) => {
    if (busy.current) return;
    if (!hasImageChanged(result)) {
      close();
      return;
    }
    busy.current = true;
    try {
      await commit(result);
      close();
    } catch {
      // La nota no cambió. El editor se vuelve a montar (sale de «Guardando…») conservando las marcas.
      setError(true);
      setFailed(previous => ({ key: previous.key + 1, shapes: result.shapes }));
    } finally {
      busy.current = false;
    }
  };

  return (
    <ConfigProvider theme={antdTheme} getPopupContainer={() => wrapperRef.current || document.body}>
      <div ref={wrapperRef} style={{ position: 'fixed', inset: 0, zIndex: OVERLAY_Z_INDEX }}>
        <ScreenshotEditor
          key={failed.key}
          original={original}
          initialShapes={failed.shapes}
          t={t}
          enableCover
          onSave={result => void onSave(result)}
          onCancel={close}
        />
        {error && (
          <div
            role="alert"
            className="fixed left-1/2 top-14 z-[60] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 shadow"
          >
            {t.editor.saveError}
          </div>
        )}
      </div>
    </ConfigProvider>
  );
}

/**
 * Descarga el original, abre el editor y resuelve cuando se cierra (o enseguida si no se pudo abrir).
 * Si no se puede abrir muestra «No se pudo abrir la imagen para editarla.» y no monta nada.
 */
export async function openEvidenceImageEditor({ src, commit }: Options): Promise<void> {
  const lang = currentLanguage();
  let original: string;
  try {
    original = await fetchImageAsDataUrl(src);
  } catch {
    message.error(widgetMessages(lang).editor.loadError);
    return;
  }

  await new Promise<void>(resolve => {
    const host = document.createElement('div');
    host.className = 'qa-evidence-image-editor';
    document.body.append(host);
    const inerted = Array.from(document.body.children).filter(
      (element): element is HTMLElement => element !== host && element instanceof HTMLElement && !element.inert,
    );
    for (const element of inerted) element.inert = true;
    const root = createRoot(host);
    let closed = false;
    // antd (Modal/Drawer) cierra con Escape desde un listener de `window`: el teclado del editor no debe llegar ahí.
    // Se corta la propagación en `document`, después de los listeners propios del editor de capturas.
    const keepKeysHere = (event: KeyboardEvent) => event.stopPropagation();
    document.addEventListener('keydown', keepKeysHere);
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', keepKeysHere);
      for (const element of inerted) element.inert = false;
      resolve();
      // No se desmonta en mitad de un commit de React.
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 0);
    };
    root.render(<Dialog original={original} lang={lang} commit={commit} close={close} />);
  });
}
