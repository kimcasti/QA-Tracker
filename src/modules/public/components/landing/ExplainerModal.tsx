import { Modal } from 'antd';
import qaTrackerExplainer from '../../../../assets/qa-tracker-explainer.png';

type ExplainerModalProps = {
  open: boolean;
  onClose: () => void;
};

export function ExplainerModal({ open, onClose }: ExplainerModalProps) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      rootClassName="qa-public font-public"
      destroyOnHidden
      width="min(1400px, calc(100vw - 32px))"
      className="[&_.ant-modal-content]:overflow-hidden [&_.ant-modal-content]:rounded-[28px] [&_.ant-modal-content]:p-0 [&_.ant-modal-content]:shadow-[0_28px_80px_rgba(11,41,69,0.22)]"
      closeIcon={<span className="text-xl text-qa-muted">×</span>}
    >
      <div className="bg-qa-bg">
        <div className="border-b border-qa-border px-5 py-4 md:px-7">
          <h2 className="qa-display m-0 pr-8 text-xl text-qa-text">Así funciona QA Tracker</h2>
        </div>

        <div className="max-h-[78vh] overflow-auto p-3 md:p-5">
          <div className="overflow-hidden rounded-[22px] border border-qa-border bg-white">
            <img
              src={qaTrackerExplainer}
              alt="Diagrama explicativo del flujo de QA Tracker"
              className="block h-auto w-full"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
