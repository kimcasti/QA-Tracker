import { CheckCircleFilled } from '@ant-design/icons';
import { Button } from 'antd';
import { useEffect, useRef } from 'react';
import type { WidgetMessages } from './messages';

interface Props {
  t: WidgetMessages;
  onAnother: () => void;
  onClose: () => void;
}

export default function SuccessState({ t, onAnother, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div role="status" aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <CheckCircleFilled className="text-5xl" style={{ color: 'var(--qa-color-status-completed, #149b8b)' }} aria-hidden />
      <h2 ref={heading} tabIndex={-1} className="m-0 text-lg font-semibold text-slate-800 outline-none">
        {t.successTitle}
      </h2>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="primary" onClick={onAnother}>
          {t.anotherOne}
        </Button>
        <Button onClick={onClose}>{t.close}</Button>
      </div>
    </div>
  );
}
