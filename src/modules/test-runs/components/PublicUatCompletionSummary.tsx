import { Button, Modal } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../../i18n/format';
import { labelTestResult } from '../../../i18n/labels';
import { createPortal } from 'react-dom';
import { TestResult } from '../../../types';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import type { PublicUatSessionDetail } from '../types/model';
import './publicUatCompletionSummary.css';

type Props = {
  data: PublicUatSessionDetail;
  open: boolean;
  onClose: () => void;
};

function SummaryContent({ data }: { data: PublicUatSessionDetail }) {
  const { t } = useTranslation();
  const results = [...(data.testRun?.results || [])].sort((a, b) =>
    (a.orderIndex ?? Number.MAX_SAFE_INTEGER) - (b.orderIndex ?? Number.MAX_SAFE_INTEGER)
    || a.testCaseId.localeCompare(b.testCaseId),
  );
  const counts = [
    { result: TestResult.PASSED, label: t('execution.uatSummary.approved'), icon: '✓', color: 'text-emerald-700' },
    { result: TestResult.FAILED, label: t('execution.uatSummary.failed'), icon: '✕', color: 'text-rose-700' },
    { result: TestResult.BLOCKED, label: t('execution.uatSummary.blocked'), icon: '⊘', color: 'text-amber-700' },
  ];
  const completedDate = data.session.completedAt ? new Date(data.session.completedAt) : null;
  const completedAt = completedDate && !Number.isNaN(completedDate.getTime())
    ? formatDateTime(completedDate, { dateStyle: 'long', timeStyle: 'short' })
    : t('execution.uatSummary.notAvailable');

  return (
    <article className="uat-completion-summary text-slate-700">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-sky-700">{t('execution.uatSummary.receipt')}</p>
      <h2 className="mb-2 mt-0 break-words text-xl font-semibold text-slate-900">{data.testRun?.title}</h2>
      <p className="mb-4 mt-0 text-sm">{t('execution.uatSummary.thanks')}</p>
      <dl className="mb-5 grid gap-2 text-sm">
        <div><dt className="inline font-semibold">{t('execution.uatSummary.participant')}</dt><dd className="m-0 inline">{data.session.participantName || t('execution.uatSummary.notAvailable')}</dd></div>
        <div><dt className="inline font-semibold">{t('execution.uatSummary.finished')}</dt><dd className="m-0 inline">{completedAt}</dd></div>
        <div><dt className="inline font-semibold">{t('execution.uatSummary.totalCases')}</dt><dd className="m-0 inline">{results.length}</dd></div>
      </dl>
      <div className="mb-5 grid grid-cols-3 gap-1.5 sm:gap-2">
        {counts.map(item => (
          <div key={item.result} className="rounded-xl border border-slate-200 bg-slate-50 px-1 py-3 sm:px-2 text-center">
            <div className={`text-xl font-semibold ${item.color}`}>
              <span aria-hidden="true" className="mr-1 text-sm">{item.icon}</span>
              {results.filter(result => result.result === item.result).length}
            </div>
            <div className="text-xs">{item.label}</div>
          </div>
        ))}
      </div>
      <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
        <caption className="mb-2 text-left font-semibold text-slate-800">{t('execution.uatSummary.resultsByCase')}</caption>
        <thead>
          <tr className="border-b border-slate-300">
            <th scope="col" className="w-1/4 py-2 pr-2">{t('execution.uatSummary.module')}</th>
            <th scope="col" className="py-2 pr-2">{t('execution.uatSummary.testCase')}</th>
            <th scope="col" className="w-1/4 py-2">{t('execution.uatSummary.result')}</th>
          </tr>
        </thead>
        <tbody>
          {results.map(result => (
            <tr key={result.id} className="border-b border-slate-200 align-top">
              <td className="break-words py-3 pr-2">{result.moduleName || t('execution.uatSummary.noModule')}</td>
              <td className="break-words py-3 pr-2">{result.testCaseTitle || t('execution.uatSummary.testCase')}</td>
              <td className="break-words py-3 font-medium">{labelTestResult(result.result, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

export default function PublicUatCompletionSummary({ data, open, onClose }: Props) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('uat-summary-printing');
    return () => document.body.classList.remove('uat-summary-printing');
  }, [open]);

  return (
    <>
      <Modal
        title={t('execution.uatSummary.title')}
        open={open}
        onCancel={onClose}
        width={760}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={onClose}>{t('execution.uatSummary.close')}</Button>
            <Button type="primary" icon={<PrinterOutlined />} onClick={() => window.print()}>
              {t('execution.uatSummary.print')}
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex justify-center">
          <BugitoFigure pose="gracias" size={96} />
        </div>
        <SummaryContent data={data} />
      </Modal>
      {open ? createPortal(
        <div className="uat-summary-print-root"><SummaryContent data={data} /></div>,
        document.body,
      ) : null}
    </>
  );
}
