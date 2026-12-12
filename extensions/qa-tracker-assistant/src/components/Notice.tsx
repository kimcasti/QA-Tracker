import {useEffect} from 'react';
import {CloseOutlined} from '@ant-design/icons';
import {Tooltip} from 'antd';
import {t} from '../strings';

export type NoticeType = 'success' | 'info' | 'warning' | 'error';
export type NoticeData = {
  type: NoticeType;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
};

const SUCCESS_VISIBLE_MS = 6000;

type Props = NoticeData & {onClose?: () => void};

/** Aviso tipado. Los de error se anuncian como alerta; los de éxito se ocultan solos a los 6 s. */
export function Notice({type, text, actionLabel, onAction, onClose}: Props) {
  useEffect(() => {
    if (type !== 'success' || !onClose) return undefined;
    const timer = setTimeout(onClose, SUCCESS_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [type, text, onClose]);

  return (
    <div className={`notice notice-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <p className="notice-text">{text}</p>
      <div className="notice-actions">
        {actionLabel && onAction && (
          <button type="button" className="btn btn-secondary btn-small" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        {onClose && (
          <Tooltip title={t('common.closeNotice')}>
            <button type="button" className="icon-button" aria-label={t('common.closeNotice')} onClick={onClose}>
              <CloseOutlined aria-hidden="true" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
