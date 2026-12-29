import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDateTime, formatNumber } from '../../../i18n/format';
import { Alert, Button, Checkbox, Input, Modal, Spin, Tag, Typography } from 'antd';
import { SearchOutlined, SendOutlined } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import type { Functionality, TestCase, TestRun } from '../../../types';
import { runTrackedExport } from '../../plans/services/planAccessService';
import { getTestRunById } from '../../test-runs/services/testRunsService';
import { buildRunPdfBlob } from '../../../utils/runPdfAttachment';
import { useJiraIssueLookup, useJiraSendComment, useJiraStatus } from '../hooks/useJira';
import type { JiraCommentInput, JiraCommentResult, JiraIssueLookup } from '../services/jiraService';
import {
  JIRA_COMMENT_MAX, JIRA_PDF_MAX_BYTES, buildExploratoryJiraComment, classifySendFailure,
  parseIssueInput, resolveSendIntent, setPdfLine, type SendFailureKind, type SendIntent,
} from '../utils/exploratoryJiraComment';
import { JiraAccountNotice, JiraStatusNotices, getJiraAccountIssue } from './JiraConnectionNotices';

type Phase = 'idle' | 'preparing' | 'sending';
type PreparedPdf = { blob: Blob; fileName: string };
type SendRequest = JiraCommentInput & { issueKey: string };
type Failure = { kind: SendFailureKind; message: string };
const compactButton = 'max-sm:!h-11';
const errorText = (error: unknown) => toApiError(error).message;
const megabytes = (bytes: number) => `${formatNumber(bytes / (1024 * 1024), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/**
 * Publishes a comment (and optionally the exploration PDF) on an existing Jira ticket.
 * Mount it only while open: closing and reopening starts from zero.
 */
export function ExploratoryJiraSendModal({ run, projectKey, functionalities, testCases, canExport, hasDrafts, initialTicket, onClose }: {
  run: TestRun; projectKey: string; functionalities: Functionality[]; testCases: TestCase[];
  canExport: boolean; hasDrafts: boolean; onClose: () => void;
  /** Ticket ya elegido: rellena el campo y se busca solo una vez. Enviar sigue requiriendo el clic. */
  initialTicket?: string;
}) {
  const { t } = useTranslation();
  const status = useJiraStatus(projectKey);
  const lookup = useJiraIssueLookup(projectKey);
  const send = useJiraSendComment(projectKey);
  const destination = status.data?.destination;
  const accountIssue = getJiraAccountIssue(status);

  const [loadTick, setLoadTick] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [ticketInput, setTicketInput] = useState(initialTicket ?? '');
  const [inputError, setInputError] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [issue, setIssue] = useState<JiraIssueLookup | null>(null);
  const [comment, setComment] = useState('');
  const [withPdf, setWithPdf] = useState(canExport);
  const [phase, setPhase] = useState<Phase>('idle');
  const [pdfProblem, setPdfProblem] = useState<{ kind: 'failed' | 'too-large'; message: string } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<JiraCommentResult | null>(null);

  const lookupToken = useRef(0);
  const inFlight = useRef(false);
  const touchedTicket = useRef(Boolean(initialTicket));
  const pendingAutoSearch = useRef(Boolean(initialTicket));
  const pdfRef = useRef<PreparedPdf | null>(null);
  const intentRef = useRef<SendIntent | null>(null);
  const lastRequest = useRef<SendRequest | null>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  // The default comment is built from what is saved, not from the (possibly partial) row.
  useEffect(() => {
    let cancelled = false;
    setLoadError('');
    getTestRunById(run.id).then(fresh => {
      if (cancelled) return;
      setComment(buildExploratoryJiraComment({ testRun: fresh, functionalities, withPdf: canExport }));
      setLoaded(true);
    }).catch(error => { if (!cancelled) setLoadError(errorText(error)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.id, loadTick]);

  useEffect(() => {
    if (destination && !touchedTicket.current) setTicketInput(`${destination.projectKey}-`);
  }, [destination?.projectKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // On small screens the outcome sits below the fold: bring it into view when it appears.
  useEffect(() => {
    if (result || failure || pdfProblem) outcomeRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [result, failure, pdfProblem]);

  const busy = phase !== 'idle';
  const awaitingCheck = failure?.kind === 'unknown' || failure?.kind === 'in-progress';
  const awaitingReview = failure?.kind === 'uncertain' && !reviewed;
  const locked = busy || awaitingCheck || awaitingReview || Boolean(result);
  const length = comment.length;
  const canSend = Boolean(issue) && loaded && comment.trim().length > 0 && length <= JIRA_COMMENT_MAX
    && Boolean(status.data?.sendingEnabled) && !accountIssue && !awaitingReview && !result && !busy;
  const lastSend = issue?.previousSends.length
    ? issue.previousSends.reduce((latest, item) => (Date.parse(item.sentAt) > Date.parse(latest.sentAt) ? item : latest))
    : undefined;

  const changeTicket = (value: string) => {
    touchedTicket.current = true;
    lookupToken.current += 1;
    lastRequest.current = null;
    setTicketInput(value); setInputError(''); setLookupError(''); setIssue(null); setSearching(false); setFailure(null); setReviewed(false);
  };

  const search = async () => {
    if (locked || searching) return;
    const parsed = parseIssueInput(ticketInput, destination?.site);
    if (!parsed.ok) { setInputError(parsed.error); setIssue(null); return; }
    const token = ++lookupToken.current;
    setInputError(''); setLookupError(''); setIssue(null); setSearching(true);
    if (ticketInput.trim() !== parsed.key) setTicketInput(parsed.key);
    try {
      const found = await lookup.mutateAsync({ issueKey: parsed.key, testRunId: run.id });
      if (token === lookupToken.current) setIssue(found);
    } catch (error) {
      if (token === lookupToken.current) setLookupError(errorText(error));
    } finally {
      if (token === lookupToken.current) setSearching(false);
    }
  };

  // Same path as the «Buscar ticket» button, as soon as the connection allows it.
  useEffect(() => {
    if (!pendingAutoSearch.current || !destination || accountIssue) return;
    pendingAutoSearch.current = false;
    void search();
  }, [destination, accountIssue]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePdf = (checked: boolean) => {
    setWithPdf(checked); setPdfProblem(null);
    setComment(previous => setPdfLine(previous, checked));
  };

  const confirmReview = (checked: boolean) => {
    setReviewed(checked);
    // After an uncertain result the old sendId stays blocked on the server: a new one is needed.
    if (checked) intentRef.current = null;
  };

  /** Reuses the saved blob: a retry never regenerates it nor consumes another export. */
  const ensurePdf = async (): Promise<PreparedPdf | null> => {
    let prepared = pdfRef.current;
    if (!prepared) {
      setPhase('preparing');
      try {
        const fresh = await getTestRunById(run.id);
        prepared = await runTrackedExport({
          projectId: fresh.projectId || projectKey,
          action: () => buildRunPdfBlob(fresh, { functionalities, testCases }),
        });
        pdfRef.current = prepared;
      } catch (error) {
        setPdfProblem({ kind: 'failed', message: errorText(error) });
        return null;
      }
    }
    if (prepared.blob.size > JIRA_PDF_MAX_BYTES) {
      setPdfProblem({ kind: 'too-large', message: t('execution.jiraSend.pdfTooLarge', { size: megabytes(prepared.blob.size) }) });
      return null;
    }
    return prepared;
  };

  const submit = async (check: boolean) => {
    if (inFlight.current || !issue) return;
    inFlight.current = true;
    setFailure(null); setPdfProblem(null);
    try {
      let request = check ? lastRequest.current : null;
      if (!request) {
        let file: PreparedPdf | null = null;
        if (withPdf) {
          file = await ensurePdf();
          if (!file) return;
        }
        intentRef.current = resolveSendIntent(intentRef.current, issue.key);
        request = {
          issueKey: issue.key, testRunId: run.id, sendId: intentRef.current.id, comment: comment.trim(),
          ...(file ? { file: file.blob, fileName: file.fileName } : {}),
        };
        lastRequest.current = request;
      }
      setPhase('sending');
      setResult(await send.mutateAsync(request));
    } catch (error) {
      const info = toApiError(error);
      const kind = classifySendFailure({ status: info.status, code: info.code });
      setReviewed(false);
      setFailure({
        kind,
        message: kind === 'unknown' ? t('execution.jiraSend.unknownDelivery') : info.message,
      });
    } finally {
      inFlight.current = false;
      setPhase('idle');
    }
  };

  const sendLabel = issue ? t('execution.jiraSend.sendTo', { key: issue.key }) : t('execution.jiraSend.sendToJira');

  return <Modal open centered destroyOnHidden title={t('execution.jiraSend.sendToJira')} width="min(680px, calc(100vw - 16px))"
    closable={!busy} keyboard={!busy} mask={{ closable: !busy }} onCancel={() => { if (!busy) onClose(); }}
    footer={<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button className={compactButton} disabled={busy} onClick={onClose}>{result ? t('execution.jiraSend.close') : t('execution.jiraSend.cancel')}</Button>
      {!result && (awaitingCheck
        ? <Button className={compactButton} type="primary" loading={busy} onClick={() => void submit(true)}>{t('execution.jiraSend.checkSend')}</Button>
        : <Button className={compactButton} type="primary" icon={<SendOutlined aria-hidden="true" />} loading={busy} disabled={!canSend} onClick={() => void submit(false)}>{sendLabel}</Button>)}
    </div>}>
    <div className="flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere]">
      <JiraStatusNotices status={status} />
      {destination && accountIssue && <JiraAccountNotice issue={accountIssue} destination={destination} accountSite={status.data?.site}
        isFetching={status.isFetching} onRefetch={() => void status.refetch()} />}
      {destination && !accountIssue && <>
        {status.data && !status.data.sendingEnabled && <Alert type="info" title={t('execution.jiraSend.previewOnly')}
          description={t('execution.jiraSend.previewOnlyHint')} />}
        {hasDrafts && <Alert type="info" showIcon title={t('execution.jiraSend.draftsNotIncluded')} />}

        <div>
          <label htmlFor="jira-send-ticket" className="mb-1 block font-medium text-qa-text">{t('execution.jiraSend.ticketKey')}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="jira-send-ticket" className="max-sm:!h-11" placeholder="LPAS-123" value={ticketInput} disabled={locked}
              autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="jira-send-ticket-help jira-send-ticket-error"
              aria-invalid={Boolean(inputError)} onChange={event => changeTicket(event.target.value)} onPressEnter={() => void search()} />
            <Button className={compactButton} icon={<SearchOutlined aria-hidden="true" />} loading={searching} disabled={locked || !ticketInput.trim()} onClick={() => void search()}>{t('execution.jiraSend.searchTicket')}</Button>
          </div>
          <div id="jira-send-ticket-help" className="mt-1 text-sm text-qa-secondary">{t('execution.jiraSend.ticketHelp')}</div>
          <div id="jira-send-ticket-error" role="alert" className="text-sm text-qa-danger">{inputError}</div>
        </div>

        <div aria-live="polite" className="flex flex-col gap-3">
          {searching && <div role="status" className="flex items-center gap-2 text-qa-secondary"><Spin size="small" /> {t('execution.jiraSend.searching')}</div>}
          {lookupError && <Alert type="error" showIcon title={lookupError} />}
          {issue && <section aria-label={t('execution.jiraSend.ticketFound')} className="rounded-lg border border-qa-border bg-qa-bg p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Typography.Link strong href={issue.url} target="_blank" rel="noopener noreferrer">{issue.key}</Typography.Link>
              <Tag className="!m-0">{issue.status}</Tag>
            </div>
            <div className="mt-1 font-medium text-qa-text">{issue.summary}</div>
            <div className="mt-1 text-sm text-qa-secondary">{issue.projectName && issue.projectName !== issue.projectKey ? `${issue.projectKey} · ${issue.projectName}` : issue.projectKey}</div>
          </section>}
          {issue && lastSend && <Alert type="warning" showIcon
            title={t('execution.jiraSend.alreadySent', { date: formatDateTime(lastSend.sentAt, 'shortTime') })} />}
        </div>

        {issue && <div className="flex flex-col gap-3">
          {loadError ? <Alert type="error" showIcon title={loadError} action={<Button size="small" onClick={() => setLoadTick(tick => tick + 1)}>{t('execution.jiraSend.retry')}</Button>} />
            : !loaded ? <div role="status" className="flex items-center gap-2 text-qa-secondary"><Spin size="small" /> {t('execution.jiraSend.preparingComment')}</div>
            : <div>
              <label htmlFor="jira-send-comment" className="mb-1 block font-medium text-qa-text">{t('execution.jiraSend.comment')}</label>
              <Input.TextArea id="jira-send-comment" rows={10}
                value={comment} disabled={locked} aria-describedby="jira-send-count jira-send-visibility"
                onChange={event => { setComment(event.target.value); }} />
              <div id="jira-send-count" className={`mt-1 text-right text-sm ${length > JIRA_COMMENT_MAX ? 'text-qa-danger' : 'text-qa-secondary'}`}>
                {length}/{JIRA_COMMENT_MAX}{length > JIRA_COMMENT_MAX ? t('execution.jiraSend.shortenComment') : ''}
              </div>
            </div>}

          <Checkbox className="max-sm:!min-h-11 !items-center" checked={withPdf && canExport} disabled={!canExport || locked} onChange={event => togglePdf(event.target.checked)}>
            {t('execution.jiraSend.attachPdf')}
          </Checkbox>
          {!canExport && <div className="text-sm text-qa-secondary">{t('execution.jiraSend.roleNoExport')}</div>}
          <div id="jira-send-visibility" className="text-sm text-qa-secondary">{t('execution.jiraSend.visibility')}</div>

          <div ref={outcomeRef} aria-live="polite" className="flex flex-col gap-3">
            {phase === 'preparing' && <div role="status" className="flex items-center gap-2 text-qa-secondary"><Spin size="small" /> {t('execution.jiraSend.preparingPdf')}</div>}
            {phase === 'sending' && <div role="status" className="flex items-center gap-2 text-qa-secondary"><Spin size="small" /> {t('execution.jiraSend.sending')}</div>}
            {pdfProblem && <Alert type="warning" showIcon title={pdfProblem.kind === 'failed' ? t('execution.jiraSend.pdfFailed') : t('execution.jiraSend.pdfTooLargeTitle')}
              description={<div><div>{pdfProblem.message}</div>
                <div className="mt-1">{t('execution.jiraSend.retryOrSendComment')}</div>
                <Button className={`mt-2 ${compactButton}`} size="small" onClick={() => togglePdf(false)}>{t('execution.jiraSend.sendWithoutPdf')}</Button></div>} />}
            {failure?.kind === 'rejected' && <Alert type="error" showIcon title={failure.message} />}
            {failure?.kind === 'unknown' && <Alert type="warning" showIcon title={failure.message}
              description={t('execution.jiraSend.unknownHint')} />}
            {failure?.kind === 'in-progress' && <Alert type="info" showIcon title={failure.message}
              description={t('execution.jiraSend.inProgressHint')} />}
            {failure?.kind === 'uncertain' && issue && <Alert type="warning" showIcon title={failure.message}
              description={<div>
                <div><Typography.Link href={issue.url} target="_blank" rel="noopener noreferrer">{t('execution.jiraSend.openInJira', { key: issue.key })}</Typography.Link></div>
                <Checkbox className="mt-2 max-sm:!min-h-11 !items-center" checked={reviewed} onChange={event => confirmReview(event.target.checked)}>{t('execution.jiraSend.reviewedTicket')}</Checkbox>
              </div>} />}
            {result && <Alert type={result.warning ? 'warning' : 'success'} showIcon title={t('execution.jiraSend.sent')}
              description={<div>
                <Typography.Link href={result.url} target="_blank" rel="noopener noreferrer">{t('execution.jiraSend.openInJira', { key: result.key })}</Typography.Link>
                {result.warning && <div className="mt-1">{result.warning}</div>}
              </div>} />}
          </div>
        </div>}
      </>}
    </div>
  </Modal>;
}
