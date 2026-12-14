import { CameraOutlined, DeleteOutlined, VideoCameraOutlined } from '@ant-design/icons';
import { Alert, Button, Tooltip } from 'antd';
import type { WidgetMessages } from './messages';

export type RecordStatus = 'idle' | 'recording' | 'denied' | 'unsupported' | 'failed' | 'too_large';

export const RECORD_HELP_ID = 'obs-record-help';

interface ButtonProps {
  /** Grabación soportada por el navegador y activada en el proyecto. */
  enabled: boolean;
  /** Ya hay una foto o una grabación: el botón se sustituye por las acciones de esa evidencia. */
  hidden: boolean;
  status: RecordStatus;
  disabled?: boolean;
  onRecord: () => void;
  t: WidgetMessages;
}

/** Botón «Grabar 5 segundos» junto al de la cámara. La ayuda va en `RecordingStatus` (descrita por aria-describedby). */
export function RecordingButton({ enabled, hidden, status, disabled, onRecord, t }: ButtonProps) {
  if (!enabled || hidden) return null;
  return (
    <Button
      size="small"
      htmlType="button"
      icon={<VideoCameraOutlined />}
      loading={status === 'recording'}
      disabled={disabled}
      onClick={onRecord}
      aria-describedby={RECORD_HELP_ID}
    >
      {t.record}
    </Button>
  );
}

interface PreviewProps {
  recording: string;
  status: RecordStatus;
  captureSupported: boolean;
  disabled?: boolean;
  onRecord: () => void;
  onCapture: () => void;
  onRemove: () => void;
  t: WidgetMessages;
}

/** Reproductor de la grabación (el `src` ya se validó con `isSafeRecordingSrc`) con acciones en iconos. */
export function RecordingPreview({ recording, status, captureSupported, disabled, onRecord, onCapture, onRemove, t }: PreviewProps) {
  const tip = (title: string) => ({ title, placement: 'left' as const, trigger: ['hover', 'focus'] as ('hover' | 'focus')[] });
  return (
    <figure aria-label={t.recordTitle} className="m-0 flex h-full min-h-0 min-w-0 items-start gap-2">
      <video
        src={recording}
        controls
        muted
        playsInline
        preload="metadata"
        aria-label={t.recordPreviewLabel}
        className="block max-h-40 min-h-0 min-w-0 flex-1 rounded-lg border border-slate-200 bg-black object-contain"
      />
      <div
        role="toolbar"
        aria-orientation="vertical"
        aria-label={t.recordActions}
        className="flex shrink-0 flex-col gap-1 rounded-lg bg-[#e2e8f0] p-[3px]"
      >
        <Tooltip {...tip(t.recordAgain)}>
          <Button
            htmlType="button"
            type="text"
            aria-label={t.recordAgain}
            icon={<VideoCameraOutlined />}
            loading={status === 'recording'}
            disabled={disabled}
            onClick={onRecord}
            className="!h-8 !w-8 !min-w-0 !p-0"
          />
        </Tooltip>
        {captureSupported && (
          <Tooltip {...tip(t.switchToPhoto)}>
            <Button
              htmlType="button"
              type="text"
              aria-label={t.switchToPhoto}
              icon={<CameraOutlined />}
              disabled={disabled || status === 'recording'}
              onClick={onCapture}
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
            disabled={disabled || status === 'recording'}
            onClick={onRemove}
            className="!h-8 !w-8 !min-w-0 !p-0 hover:!bg-red-50 hover:!text-red-600 focus-visible:!bg-red-50 focus-visible:!text-red-600"
          />
        </Tooltip>
      </div>
    </figure>
  );
}

interface StatusProps {
  enabled: boolean;
  hasRecording: boolean;
  hasEvidence: boolean;
  status: RecordStatus;
  t: WidgetMessages;
}

/** Ayuda, aviso de privacidad y estados de la grabación; siempre montado dentro de la caja. */
export function RecordingStatus({ enabled, hasRecording, hasEvidence, status, t }: StatusProps) {
  return (
    <div className="min-w-0">
      {enabled && !hasEvidence && (
        <p id={RECORD_HELP_ID} className="m-0 mt-2 text-xs text-slate-500">{t.recordHelp}</p>
      )}
      {hasRecording && <Alert className="mt-2" type="warning" showIcon title={t.recordPrivacy} />}
      <div aria-live="polite">
        {status === 'recording' && <p className="m-0 mt-2 text-xs text-slate-500">{t.recordRecording}</p>}
        {status === 'denied' && <Alert className="mt-2" type="info" showIcon title={t.recordDenied} />}
        {status === 'failed' && <Alert className="mt-2" type="warning" showIcon title={t.recordFailed} />}
        {status === 'too_large' && <Alert className="mt-2" type="warning" showIcon title={t.recordTooLarge} />}
      </div>
    </div>
  );
}
