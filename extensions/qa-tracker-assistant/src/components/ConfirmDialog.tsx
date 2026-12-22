import type {ReactNode} from 'react';
import {Modal} from 'antd';

export type DialogAction = {key: string; label: string; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean};

type Props = {
  open: boolean;
  title: string;
  children?: ReactNode;
  /** Más ancho y con desplazamiento propio, para diálogos con formulario. */
  wide?: boolean;
  actions: DialogAction[];
  /** Se llama con la clave de la acción pulsada. */
  onAction: (key: string) => void;
  /** Esc o clic fuera: equivale a cancelar. */
  onCancel: () => void;
};

/** Confirmación propia (nunca `window.confirm`). Al cerrarse, el foco vuelve al botón que la abrió. */
export function ConfirmDialog({open, title, children, wide, actions, onAction, onCancel}: Props) {
  return (
    <Modal
      open={open}
      title={title}
      onCancel={onCancel}
      closable={false}
      maskClosable={false}
      centered
      width={wide ? 'min(560px, calc(100vw - 16px))' : 360}
      classNames={wide ? {body: 'dialog-scroll'} : undefined}
      destroyOnHidden
      footer={
        <div className="dialog-actions">
          {actions.map(action => (
            <button
              key={action.key}
              type="button"
              className={`btn btn-${action.variant ?? 'secondary'}`}
              disabled={action.disabled}
              onClick={() => onAction(action.key)}
            >
              {action.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="dialog-body">{children}</div>
    </Modal>
  );
}
