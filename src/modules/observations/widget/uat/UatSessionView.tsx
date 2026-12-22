import { ArrowLeftOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Collapse, Popconfirm, Progress } from 'antd';
import { useEffect, useRef, type RefObject } from 'react';
import type { WidgetMessages } from '../messages';
import type { CaptureStatus } from '../ScreenshotField';
import ModeLink from './ModeLink';
import UatCaseBody,{ type UatImageRequest } from './UatCaseBody';
import UatResultTag from './UatResultTag';
import {
  countByResult,
  countWithResult,
  fillTemplate,
  formatUatDate,
  hasUnsavedUatChanges,
  isUatCaseDirty,
  permissionsOf,
  uatFinishBlock,
  type UatDraft,
  type UatErrorCode,
  type UatSessionData,
} from './uatLogic';

interface Props {
  data: UatSessionData;
  drafts: Record<string, UatDraft | undefined>;
  t: WidgetMessages;
  lang: 'es' | 'en';
  headingRef: RefObject<HTMLHeadingElement | null>;
  activeKey: string | undefined;
  savingId: string | null;
  savedId: string | null;
  caseErrors: Record<string, UatErrorCode | undefined>;
  /** Aviso de sesión (p. ej. recargada tras `stale` o `incomplete`). */
  notice: UatErrorCode | null;
  finishing: boolean;
  finishError: UatErrorCode | null;
  captureSupported: boolean;
  capture: { caseId: string; status: CaptureStatus } | null;
  imageRequest: ({ caseId: string } & UatImageRequest) | null;
  onActiveKey: (key: string | undefined) => void;
  onDraft: (caseId: string, patch: UatDraft) => void;
  onSave: (caseId: string) => void;
  onCapture: (caseId: string) => void;
  onFinish: () => void;
  onLeave: () => void;
  onClose: () => void;
  /** Vuelve al formulario de comentario sin cerrar la sesión. */
  onBack?: () => void;
}

/** Sesión abierta: cabecera y pie fijos, y solo el cuerpo con scroll. */
export default function UatSessionView(props: Props) {
  const {
    data, drafts, t, lang, headingRef, activeKey, savingId, savedId, caseErrors, notice, finishing, finishError,
    captureSupported, capture, imageRequest,
  } = props;
  const u = t.uat;
  const { session, cases } = data;
  const permissions = permissionsOf(session);
  const closed = permissions.readOnly;
  const done = countWithResult(cases);
  const percent = cases.length ? Math.round((done / cases.length) * 100) : 0;
  const expires = formatUatDate(session.expiresAt, lang);
  const unsaved = hasUnsavedUatChanges(cases, drafts, permissions);
  const block = uatFinishBlock(data, drafts);
  const counts = countByResult(cases);
  const participant = session.participantName.trim();

  // Al pasar a la vista finalizada: scroll arriba, foco en el aviso y casos plegados.
  const bodyRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef<HTMLDivElement>(null);
  const { onActiveKey } = props;
  useEffect(() => {
    if (!closed) return;
    bodyRef.current?.scrollTo({ top: 0 });
    onActiveKey(undefined);
    const timer = setTimeout(() => finishedRef.current?.focus({ preventScroll: true }), 60);
    return () => clearTimeout(timer);
  }, [closed, onActiveKey]);

  const finishHint =
    block === 'missingResults' ? u.finishMissingResults : block === 'unsaved' ? u.finishUnsaved : block === 'noCases' ? u.finishNoCases : null;

  const items = cases.map((item, index) => {
    const dirty = isUatCaseDirty(item, drafts[item.documentId], permissions);
    const effective = drafts[item.documentId]?.result ?? item.result;
    return {
      key: item.documentId,
      label: (
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-h-[22px] flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="text-xs font-semibold text-qa-secondary">{fillTemplate(u.caseLabel, { n: index + 1 })}</span>
            <span className="flex flex-wrap items-center justify-end gap-1">
              <UatResultTag result={item.result} t={t} />
              {dirty && (
                <span className="inline-flex shrink-0 items-center rounded-md border border-qa-accent bg-qa-accent-soft px-2 py-0.5 text-xs font-medium text-qa-text">
                  {u.unsaved}
                  <span className="sr-only">{effective !== item.result ? ` (${u.results[effective]})` : ''}</span>
                </span>
              )}
            </span>
          </div>
          <span className="min-w-0 break-words text-sm font-semibold text-qa-text">{item.title}</span>
        </div>
      ),
      children: (
        <UatCaseBody
          item={item}
          draft={drafts[item.documentId]}
          permissions={permissions}
          dirty={dirty}
          saving={savingId === item.documentId}
          justSaved={savedId === item.documentId}
          error={caseErrors[item.documentId] ?? null}
          t={t}
          captureSupported={captureSupported}
          captureStatus={capture?.caseId === item.documentId ? capture.status : 'idle'}
          imageRequest={imageRequest?.caseId === item.documentId ? imageRequest : null}
          onDraft={patch => props.onDraft(item.documentId, patch)}
          onSave={() => props.onSave(item.documentId)}
          onCapture={() => props.onCapture(item.documentId)}
        />
      ),
    };
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <header className="shrink-0 border-b border-qa-border px-4 py-3">
        {props.onBack && (
          <ModeLink onClick={props.onBack} icon={<ArrowLeftOutlined aria-hidden />} className="-ml-2 -mt-2">
            {u.backToComments}
          </ModeLink>
        )}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 ref={headingRef} tabIndex={-1} className="m-0 line-clamp-2 break-words text-base font-semibold text-qa-text outline-none">
              {data.title}
            </h1>
            {participant && (
              <p className="m-0 mt-1 flex items-center gap-1.5 break-words text-sm font-semibold text-qa-primary">
                <UserOutlined aria-hidden />
                <span className="min-w-0">{fillTemplate(u.participant, { name: participant })}</span>
              </p>
            )}
          </div>
          {!closed && (
            <Popconfirm
              title={unsaved ? u.leaveConfirmUnsaved : u.leaveConfirm}
              okText={u.leaveOk}
              cancelText={u.leaveCancel}
              placement="bottomRight"
              rootClassName="[&_.ant-popconfirm-buttons]:!whitespace-normal [&_.ant-popconfirm-title]:break-words"
              styles={{ root: { maxWidth: 'calc(100vw - 32px)' } }}
              onConfirm={props.onLeave}
            >
              <Button type="text" htmlType="button" className="!h-11 shrink-0">
                {u.leave}
              </Button>
            </Popconfirm>
          )}
        </div>
        <p className="m-0 mt-2 text-xs text-qa-secondary">{fillTemplate(u.progress, { done, total: cases.length })}</p>
        <div aria-hidden="true">
          <Progress percent={percent} size="small" showInfo={false} className="!m-0 !leading-none" />
        </div>
        {expires && !closed && <p className="m-0 mt-1 text-xs text-qa-secondary">{fillTemplate(u.expires, { date: expires })}</p>}
      </header>

      <div ref={bodyRef} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-4 py-3">
        {closed && (
          <>
            <div ref={finishedRef} tabIndex={-1} className="rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-qa-accent">
              <Alert
                type="success"
                showIcon
                title={participant ? fillTemplate(u.finished, { name: participant }) : u.finishedAnonymous}
              />
            </div>
            {session.status !== 'completed' && <Alert type="info" showIcon title={u.readOnlyNotice} />}
            <dl className="m-0 grid grid-cols-3 gap-2 text-center">
              {[
                { label: u.countPassed, value: counts.passed },
                { label: u.countFailed, value: counts.failed },
                { label: u.countBlocked, value: counts.blocked },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg border border-qa-border bg-qa-bg px-1 py-2">
                  <dd className="m-0 text-xl font-semibold text-qa-text">{value}</dd>
                  <dt className="text-xs text-qa-secondary">{label}</dt>
                </div>
              ))}
            </dl>
          </>
        )}
        {session.deliveryNotes && <Alert type="info" showIcon title={u.deliveryNotes} description={<p className="m-0 whitespace-pre-line break-words">{session.deliveryNotes}</p>} />}
        {notice && <Alert type="warning" showIcon title={u.errors[notice]} />}
        {cases.length === 0 ? (
          <p className="m-0 text-sm text-qa-secondary">{u.noCases}</p>
        ) : (
          <Collapse
            accordion
            items={items}
            activeKey={activeKey ? [activeKey] : []}
            onChange={keys => {
              const list = Array.isArray(keys) ? keys : [keys];
              props.onActiveKey(list.length ? String(list[list.length - 1]) : undefined);
            }}
            className="!bg-white"
          />
        )}
      </div>

      <footer className="shrink-0 border-t border-qa-border bg-white px-4 py-3">
        {finishError && <Alert className="mb-2" type="error" showIcon title={u.errors[finishError]} />}
        {!closed && finishHint && (
          <p id="uat-finish-hint" className="m-0 mb-2 text-xs leading-snug text-qa-secondary">
            {finishHint}
          </p>
        )}
        <div className="flex items-stretch gap-2">
          <Button htmlType="button" size="large" className="!h-11 shrink-0 whitespace-nowrap" onClick={props.onClose}>
            {t.close}
          </Button>
          {closed ? (
            <Button type="primary" htmlType="button" size="large" className="!h-11 min-w-0 flex-1 whitespace-nowrap" onClick={props.onLeave}>
              {u.leaveSession}
            </Button>
          ) : (
            <Popconfirm
              title={u.finishConfirm}
              okText={u.finishOk}
              cancelText={u.finishCancel}
              placement="topRight"
              rootClassName="[&_.ant-popconfirm-buttons]:!whitespace-normal [&_.ant-popconfirm-title]:break-words"
              styles={{ root: { maxWidth: 'calc(100vw - 32px)' } }}
              disabled={block !== null}
              onConfirm={props.onFinish}
            >
              <Button
                type="primary"
                htmlType="button"
                size="large"
                className="!h-11 min-w-0 flex-1 whitespace-nowrap"
                loading={finishing}
                disabled={block !== null}
                aria-describedby={finishHint ? 'uat-finish-hint' : undefined}
              >
                {finishing ? u.finishing : u.finish}
              </Button>
            </Popconfirm>
          )}
        </div>
      </footer>
    </div>
  );
}
