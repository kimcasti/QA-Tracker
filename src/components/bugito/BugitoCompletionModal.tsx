import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Typography } from 'antd';
import { BugitoFigure } from './BugitoFigure';
import { summarizeCompletion } from './completionSummary';
import type { CompletionInput, CompletionSummary } from './completionSummary';

interface BugitoCompletionModalProps {
  summary: CompletionInput | null;
  onClose: () => void;
}

export function BugitoCompletionModal({ summary, onClose }: BugitoCompletionModalProps) {
  const { t } = useTranslation();
  const lastRef = useRef<CompletionSummary | null>(null);
  if (summary) {
    lastRef.current = summarizeCompletion(summary);
  }
  const shown = lastRef.current;

  return (
    <Modal
      open={summary !== null}
      onCancel={onClose}
      centered
      width={420}
      title={null}
      destroyOnHidden
      footer={
        <div className="flex justify-center">
          <Button type="primary" onClick={onClose}>
            {t('workspace.bugito.done')}
          </Button>
        </div>
      }
    >
      {shown ? (
        <div className="flex flex-col items-center gap-2 pt-2 text-center">
          <BugitoFigure pose={shown.pose} size={150} />
          <Typography.Title level={4} className="!mb-0 !mt-2">
            {shown.title}
          </Typography.Title>
          <div className="text-qa-secondary">{shown.detail}</div>
          {shown.extras.length > 0 ? (
            <div className="text-qa-secondary text-sm">{shown.extras.join(' · ')}</div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
