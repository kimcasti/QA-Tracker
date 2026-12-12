import {useEffect, useRef, useState} from 'react';
import {ConfigProvider} from 'antd';
import {CheckOutlined, CloseOutlined, EditOutlined} from '@ant-design/icons';
import {createRoot, type Root} from 'react-dom/client';
import {EncodeFailure, encodeJpeg} from '../../../../src/modules/observations/embed/encode';
import ScreenshotEditor from '../../../../src/modules/observations/widget/annotate/ScreenshotEditor';
import type {Shape} from '../../../../src/modules/observations/widget/annotate/types';
import {widgetMessages} from '../../../../src/modules/observations/widget/messages';
import {t} from '../strings';
import {Spinner} from './Spinner';
import {useFontScale} from './FontSizeControl';

const MAX_SIDE = 1280;
const MAX_OUTPUT_LENGTH = 600000;
const EDITOR_MESSAGES = widgetMessages('es');
// Mismo tema que el panel (panel.tsx): el editor vive en su propia raíz de React y no hereda su ConfigProvider.
const editorTheme = (scale: number) => ({token: {colorPrimary: '#123F68', borderRadius: 8, fontSize: 14 * scale}});

type Props = {
  source: string;
  includeLabel: string;
  onInclude: (image: string) => void;
  onCancel: () => void;
};

type Edited = {dataUrl: string; shapes: Shape[]};

/**
 * Revisión obligatoria de una captura o imagen pegada. La vista previa es exactamente la imagen que se añadirá
 * (origen reducido + marcas aplanadas). «Marcar o tapar» abre el editor del widget a pantalla completa; sus marcas
 * se conservan para poder seguir editándolas sobre la imagen original, que nunca sale de este componente.
 */
export function CapturePreview({source, includeLabel, onInclude, onCancel}: Props) {
  const fontScale = useFontScale();
  const [original, setOriginal] = useState('');
  const [edited, setEdited] = useState<Edited | null>(null);
  const [final, setFinal] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const markRef = useRef<HTMLButtonElement>(null);
  const editorRoot = useRef<Root | null>(null);
  const wasEditing = useRef(false);
  const scrolled = useRef(false);

  // 1. Imagen de origen reducida a MAX_SIDE de lado mayor.
  useEffect(() => {
    let live = true;
    setOriginal('');
    setEdited(null);
    setFinal('');
    setError('');
    scrolled.current = false;
    const image = new Image();
    image.onload = () => {
      if (!live) return;
      const scale = Math.min(1, MAX_SIDE / image.width, MAX_SIDE / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setOriginal(canvas.toDataURL('image/png'));
    };
    image.onerror = () => live && setError(t('capture.openFailed'));
    image.src = source;
    return () => {
      live = false;
    };
  }, [source]);

  // 2. Imagen resultante: la aplanada por el editor (o el origen) codificada dentro del límite de la extensión.
  const flattened = edited && edited.shapes.length ? edited.dataUrl : original;
  useEffect(() => {
    if (!flattened) return;
    let live = true;
    setError('');
    const image = new Image();
    image.onload = () => {
      if (!live) return;
      try {
        setFinal(encodeJpeg(image, image.naturalWidth, image.naturalHeight, {limit: MAX_OUTPUT_LENGTH}));
      } catch (failure) {
        setFinal('');
        setError(failure instanceof EncodeFailure ? t('capture.tooLarge') : t('capture.openFailed'));
      }
    };
    image.onerror = () => live && setError(t('capture.openFailed'));
    image.src = flattened;
    return () => {
      live = false;
    };
  }, [flattened]);

  // 3. Editor: raíz de React propia fuera del panel (los atajos del panel no lo ven) y el resto del documento inerte.
  useEffect(() => {
    if (!editing) return;
    const host = document.createElement('div');
    host.className = 'qa-capture-editor';
    document.body.append(host);
    const inerted = Array.from(document.body.children).filter((element): element is HTMLElement => element !== host && element instanceof HTMLElement && !element.inert);
    for (const element of inerted) element.inert = true;
    const root = createRoot(host);
    editorRoot.current = root;
    return () => {
      for (const element of inerted) element.inert = false;
      editorRoot.current = null;
      // No se desmonta en mitad de un commit de React.
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 0);
    };
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    editorRoot.current?.render(
      <ConfigProvider theme={editorTheme(fontScale)}>
        <ScreenshotEditor
          original={original}
          initialShapes={edited?.shapes ?? []}
          t={EDITOR_MESSAGES}
          enableCover
          onSave={result => {
            setEdited(result);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </ConfigProvider>,
    );
  });

  // Al cerrar el editor el foco vuelve a «Marcar o tapar».
  useEffect(() => {
    if (wasEditing.current && !editing) markRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <section className="capture-preview" aria-label={t('capture.title')}>
      <h2>{t('capture.title')}</h2>
      <p>{t('capture.help')}</p>
      {final ? (
        <img
          className="capture-image"
          src={final}
          alt={t('capture.canvasLabel')}
          onLoad={event => {
            if (scrolled.current) return;
            scrolled.current = true;
            event.currentTarget.scrollIntoView({block: 'center'});
          }}
        />
      ) : (
        !error && <Spinner label={t('capture.preparing')} />
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button ref={markRef} type="button" className="btn btn-secondary" disabled={!original} onClick={() => setEditing(true)}>
          <EditOutlined aria-hidden="true" />
          {t('capture.mark')}
        </button>
        <button type="button" className="btn btn-primary" disabled={!final || !!error} onClick={() => onInclude(final)}>
          <CheckOutlined aria-hidden="true" />
          {includeLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          <CloseOutlined aria-hidden="true" />
          {t('capture.discard')}
        </button>
      </div>
    </section>
  );
}
