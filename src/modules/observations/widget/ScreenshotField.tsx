import { CameraOutlined, DeleteOutlined, EditOutlined, VideoCameraOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Popover, Tooltip } from 'antd';
import { useEffect, useId, useState } from 'react';
import type { WidgetMessages } from './messages';

export type CaptureStatus = 'idle' | 'capturing' | 'denied' | 'unsupported' | 'failed';

interface CommonProps {
  screenshot: string | null;
  status: CaptureStatus;
  supported: boolean;
  disabled?: boolean;
  onCapture: () => void;
  t: WidgetMessages;
}

interface PreviewProps extends CommonProps {
  onRemove: () => void;
  onEdit: () => void;
  /** Si se informa, se ofrece «Cambiar por una grabación» (la grabación está activada). */
  onRecord?: () => void;
  /** Cambia con cada captura nueva (la imagen original); abre una vez el aviso de privacidad. */
  noticeKey?: string;
}

/** Botón de cámara para la fila del pie de la caja del comentario (junto al micrófono). */
export function ScreenshotCaptureButton({ screenshot, status, supported, disabled, hidden, onCapture, t }: CommonProps & { hidden?: boolean }) {
  if (!supported || status === 'unsupported' || screenshot || hidden) return null;
  return (
    <Tooltip title={t.captureHelp}>
      <span>
        <Button
          size="small"
          htmlType="button"
          aria-label={t.capture}
          icon={<CameraOutlined />}
          loading={status === 'capturing'}
          disabled={disabled}
          onClick={onCapture}
        />
      </span>
    </Tooltip>
  );
}

/** Imagen de la captura con una barra vertical de acciones (solo iconos); va en el panel inferior del divisor. */
const NOTICE_AUTO_CLOSE_MS = 8000;

export function ScreenshotPreview({ screenshot, status, disabled, onCapture, onRemove, onEdit, onRecord, noticeKey, t }: PreviewProps) {
  const [noticeOpen, setNoticeOpen] = useState(false);
  const descId = useId();

  // Abre el aviso una sola vez por captura nueva y lo cierra a los ~8 s.
  useEffect(() => {
    if (!noticeKey) return;
    setNoticeOpen(true);
    const timer = setTimeout(() => setNoticeOpen(false), NOTICE_AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [noticeKey]);

  // Cierra con Esc (sin cerrar el panel), con clic fuera o al interactuar con otro control.
  useEffect(() => {
    if (!noticeOpen) return;
    const outside = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-obs-privacy]')) setNoticeOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setNoticeOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [noticeOpen]);

  if (!screenshot) return null;
  const tip = (title: string) => ({ title, placement: 'left' as const, trigger: ['hover', 'focus'] as ('hover' | 'focus')[] });
  return (
    <figure aria-label={t.screenshotTitle} aria-describedby={descId} className="m-0 flex h-full min-h-0 min-w-0 items-stretch gap-2">
      <p id={descId} className="sr-only">{t.capturePrivacy}</p>
      <img
        src={screenshot}
        alt={t.capturePreviewAlt}
        className="block h-full min-h-0 min-w-0 flex-1 rounded-lg border border-slate-200 object-contain"
      />
      <div
        role="toolbar"
        aria-orientation="vertical"
        aria-label={t.captureActions}
        className="flex shrink-0 flex-col gap-1 self-start rounded-lg bg-[#e2e8f0] p-[3px]"
      >
        <Tooltip {...tip(t.editCapture)}>
          <Button
            id="obs-edit-capture"
            htmlType="button"
            type="primary"
            aria-label={t.editCapture}
            icon={<EditOutlined />}
            onClick={onEdit}
            disabled={disabled || status === 'capturing'}
            className="!h-8 !w-8 !min-w-0 !bg-[#123f68] !p-0 disabled:!bg-slate-300"
          />
        </Tooltip>
        <Tooltip {...tip(t.captureAgain)}>
          <Button
            htmlType="button"
            type="text"
            aria-label={t.captureAgain}
            icon={<CameraOutlined />}
            loading={status === 'capturing'}
            onClick={onCapture}
            disabled={disabled}
            className="!h-8 !w-8 !min-w-0 !p-0"
          />
        </Tooltip>
        {onRecord && (
          <Tooltip {...tip(t.switchToRecording)}>
            <Button
              htmlType="button"
              type="text"
              aria-label={t.switchToRecording}
              icon={<VideoCameraOutlined />}
              onClick={onRecord}
              disabled={disabled || status === 'capturing'}
              className="!h-8 !w-8 !min-w-0 !p-0"
            />
          </Tooltip>
        )}
        <Tooltip {...tip(t.captureRemove)}>
          <Button
            htmlType="button"
            type="text"
            aria-label={t.captureRemove}
            icon={<DeleteOutlined />}
            onClick={onRemove}
            disabled={disabled}
            className="!h-8 !w-8 !min-w-0 !p-0 hover:!bg-red-50 hover:!text-red-600 focus-visible:!bg-red-50 focus-visible:!text-red-600"
          />
        </Tooltip>
        <div aria-hidden="true" className="mx-1 my-0.5 h-px bg-slate-300" />
        <Popover
          open={noticeOpen}
          onOpenChange={setNoticeOpen}
          trigger={['hover', 'focus', 'click']}
          placement="left"
          rootClassName="obs-privacy-popover"
          title={t.capturePrivacyTitle}
          content={<p data-obs-privacy className="m-0 max-w-[240px] text-xs text-amber-700">{t.capturePrivacy}</p>}
        >
          <Button
            data-obs-privacy
            htmlType="button"
            type="text"
            aria-label={t.capturePrivacyTitle}
            icon={<WarningOutlined />}
            className="!h-8 !w-8 !min-w-0 !p-0 !text-[#b45309] hover:!bg-amber-50"
          />
        </Popover>
      </div>
    </figure>
  );
}

/** Avisos de la captura (privacidad, no soportado, estado); siempre montado dentro de la caja. */
export function ScreenshotStatus({ status, supported, t }: Omit<CommonProps, 'onCapture' | 'disabled'>) {
  const unsupported = !supported || status === 'unsupported';
  return (
    <div className="min-w-0">
      {unsupported && <p className="m-0 mt-2 text-xs text-slate-500">{t.captureUnsupported}</p>}
      <div aria-live="polite">
        {status === 'capturing' && <p className="m-0 mt-2 text-xs text-slate-500">{t.captureCapturing}</p>}
        {status === 'denied' && <Alert className="mt-2" type="info" showIcon title={t.captureDenied} />}
        {status === 'failed' && <Alert className="mt-2" type="warning" showIcon title={t.captureFailed} />}
      </div>
    </div>
  );
}
