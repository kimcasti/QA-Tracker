import type React from 'react';
import { Button, App as AntdApp, Tooltip } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../../config/http';

type Props = {
  /** Texto visible (variante `text`) y base del `aria-label`. */
  label: string;
  /** Si se indica, sustituye al `aria-label` (p. ej. «Eliminar minuta: Seguimiento»). */
  ariaLabel?: string;
  title: React.ReactNode;
  content: React.ReactNode;
  confirmText?: string;
  successMessage: string;
  errorMessage: string;
  /** Mientras la promesa no se resuelve, el diálogo queda en estado de carga. */
  onConfirm: () => Promise<unknown>;
  onDeleted?: () => void;
  /** `icon` es discreto (zona táctil de 44 px); `text` lleva texto visible. */
  variant?: 'icon' | 'text';
  disabled?: boolean;
  /** Variante `text`: 44 px solo por debajo de `sm`; desde `sm`, altura normal de Ant. Por defecto mide 44 px siempre. */
  compactFromSm?: boolean;
  className?: string;
};

export function ConfirmDeleteButton({
  label,
  ariaLabel,
  title,
  content,
  confirmText,
  successMessage,
  errorMessage,
  onConfirm,
  onDeleted,
  variant = 'icon',
  disabled = false,
  compactFromSm = false,
  className = '',
}: Props) {
  const { t } = useTranslation();
  const { message, modal } = AntdApp.useApp();

  const confirm = () => {
    modal.confirm({
      title,
      content,
      okText: confirmText ?? t('common.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: async () => {
        try {
          await onConfirm();
          message.success(successMessage);
          onDeleted?.();
        } catch (error) {
          message.error(toApiError(error).message || errorMessage);
        }
      },
    });
  };

  if (variant === 'text') {
    return (
      <Button danger icon={<DeleteOutlined />} disabled={disabled} onClick={confirm} className={`${compactFromSm ? 'max-sm:!min-h-11' : '!min-h-11'} ${className}`.trim()}>
        {label}
      </Button>
    );
  }
  return (
    <Tooltip title={label}>
      <Button
        type="text"
        danger
        icon={<DeleteOutlined />}
        disabled={disabled}
        aria-label={ariaLabel || label}
        onClick={confirm}
        className={`!h-11 !w-11 shrink-0 rounded-xl !p-0 ${className}`.trim()}
      />
    </Tooltip>
  );
}
