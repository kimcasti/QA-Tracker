import { CameraOutlined, EditOutlined } from '@ant-design/icons';
import { Alert, Button } from 'antd';
import type { WidgetMessages } from './messages';

export type CaptureStatus = 'idle' | 'capturing' | 'denied' | 'unsupported' | 'failed';

interface Props {
  screenshot: string | null;
  status: CaptureStatus;
  supported: boolean;
  disabled?: boolean;
  onCapture: () => void;
  onRemove: () => void;
  onEdit: () => void;
  t: WidgetMessages;
}

export default function ScreenshotField({ screenshot, status, supported, disabled, onCapture, onRemove, onEdit, t }: Props) {
  const unsupported = !supported || status === 'unsupported';
  return (
    <section aria-labelledby="obs-screenshot-title" className="mb-4">
      <p id="obs-screenshot-title" className="mb-2 text-sm font-medium text-slate-700">
        {t.screenshotTitle} <span className="font-normal text-slate-500">{t.shortcutsOptional}</span>
      </p>

      {unsupported ? (
        <p className="m-0 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{t.captureUnsupported}</p>
      ) : screenshot ? (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <img src={screenshot} alt={t.capturePreviewAlt} className="block max-h-40 w-full rounded-lg object-contain" />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              id="obs-edit-capture"
              size="small"
              type="primary"
              icon={<EditOutlined />}
              onClick={onEdit}
              disabled={disabled || status === 'capturing'}
            >
              {t.editCapture}
            </Button>
            <Button size="small" onClick={onCapture} loading={status === 'capturing'} disabled={disabled}>
              {t.captureAgain}
            </Button>
            <Button size="small" onClick={onRemove} disabled={disabled}>
              {t.captureRemove}
            </Button>
          </div>
          <p className="m-0 mt-2 text-xs text-amber-700">{t.capturePrivacy}</p>
        </div>
      ) : (
        <div>
          <Button icon={<CameraOutlined />} onClick={onCapture} loading={status === 'capturing'} disabled={disabled}>
            {t.capture}
          </Button>
          <p className="m-0 mt-1 text-xs text-slate-500">{t.captureHelp}</p>
        </div>
      )}

      <div aria-live="polite">
        {status === 'capturing' && <p className="m-0 mt-2 text-xs text-slate-500">{t.captureCapturing}</p>}
        {status === 'denied' && <Alert className="mt-2" type="info" showIcon message={t.captureDenied} />}
        {status === 'failed' && <Alert className="mt-2" type="warning" showIcon message={t.captureFailed} />}
      </div>
    </section>
  );
}
