import { Button, Modal, Typography } from 'antd';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface SessionExpiredModalProps {
  open: boolean;
  onLogin: () => void;
  onClose: () => void;
}

export function SessionExpiredModal({ open, onLogin, onClose }: SessionExpiredModalProps) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={420}
      title={null}
      destroyOnHidden
      rootClassName="qa-public font-public"
      footer={
        <div className="flex justify-center">
          <Button type="primary" onClick={onLogin}>
            Iniciar sesión
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center gap-2 pt-2 text-center">
        <BugitoFigure pose="cafe" size={140} />
        <Typography.Title level={4} className="!mb-0 !mt-2">
          Tu sesión caducó
        </Typography.Title>
        <div className="text-qa-secondary">
          Por seguridad, las sesiones se cierran pasado un tiempo. Inicia sesión de nuevo para continuar.
        </div>
      </div>
    </Modal>
  );
}
