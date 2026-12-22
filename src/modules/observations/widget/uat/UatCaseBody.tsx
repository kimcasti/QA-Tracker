import { CheckCircleFilled } from '@ant-design/icons';
import { Alert, Button, ConfigProvider, Radio } from 'antd';
import { qaPalette } from '../../../../theme/palette';
import EvidenceRichEditor from '../../../../components/EvidenceRichEditor';
import type { WidgetMessages } from '../messages';
import { ScreenshotCaptureButton, ScreenshotStatus, type CaptureStatus } from '../ScreenshotField';
import UatRichText, { hasUatRichContent } from './UatRichText';
import {
  caseCommentHtml,
  type UatCase,
  type UatDraft,
  type UatErrorCode,
  type UatPermissions,
  type UatResultValue,
} from './uatLogic';
import { uatCaptureButtonId } from './uatCapture';

export interface UatImageRequest {
  id: number;
  dataUrl: string;
  onHandled: () => void;
}

interface Props {
  item: UatCase;
  draft: UatDraft | undefined;
  permissions: UatPermissions;
  dirty: boolean;
  saving: boolean;
  justSaved: boolean;
  error: UatErrorCode | null;
  t: WidgetMessages;
  captureSupported: boolean;
  captureStatus: CaptureStatus;
  imageRequest: UatImageRequest | null;
  onDraft: (patch: UatDraft) => void;
  onSave: () => void;
  onCapture: () => void;
}

function Section({ title, value }: { title: string; value: string }) {
  if (!hasUatRichContent(value)) return null;
  return (
    <section>
      <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-qa-secondary">{title}</h3>
      <UatRichText value={value} />
    </section>
  );
}

/** Cuerpo de un caso del acordeón: contexto del caso, resultado, comentario y guardado. */
export default function UatCaseBody({
  item, draft, permissions, dirty, saving, justSaved, error, t, captureSupported, captureStatus, imageRequest,
  onDraft, onSave, onCapture,
}: Props) {
  const u = t.uat;
  const canEditResult = !permissions.readOnly && permissions.allowResultEditing;
  const canEditComment = !permissions.readOnly && permissions.allowCommentEditing;
  const canCapture = canEditComment && permissions.allowEvidenceUpload && captureSupported;
  const result: UatResultValue = draft?.result ?? item.result;
  const commentHtml = draft?.notesHtml ?? caseCommentHtml(item);
  // Textos propios del fallo de captura en UAT (el formulario de comentarios conserva los suyos).
  const captureT = { ...t, captureDenied: u.captureDenied, captureFailed: u.captureFailed };
  const context = [item.module, item.functionalityName].filter(Boolean).join(' · ');

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {context && <p className="m-0 break-words text-xs text-qa-secondary">{context}</p>}
      <Section title={u.preconditions} value={item.preconditions} />
      <Section title={u.steps} value={item.testSteps} />
      <Section title={u.expected} value={item.expectedResult} />

      {canEditResult && (
        <div>
          <div id={`uat-result-label-${item.documentId}`} className="mb-1 text-sm font-medium text-qa-text">
            {u.resultLabel}
          </div>
          <ConfigProvider
            theme={{
              components: {
                Radio: {
                  buttonSolidCheckedBg: qaPalette.primary,
                  buttonSolidCheckedHoverBg: qaPalette.primaryHover,
                  buttonSolidCheckedActiveBg: qaPalette.primaryActive,
                  buttonSolidCheckedColor: qaPalette.card,
                },
              },
            }}
          >
          <Radio.Group
            block
            optionType="button"
            buttonStyle="solid"
            size="large"
            aria-labelledby={`uat-result-label-${item.documentId}`}
            value={result === 'not_executed' ? null : result}
            disabled={saving}
            onChange={event => onDraft({ result: event.target.value as UatResultValue })}
            options={[
              { value: 'passed', label: u.results.passed },
              { value: 'failed', label: u.results.failed },
              { value: 'blocked', label: u.results.blocked },
            ]}
            className="w-full [&_.ant-radio-button-wrapper]:!h-11 [&_.ant-radio-button-wrapper]:!px-1 [&_.ant-radio-button-wrapper]:!text-sm [&_.ant-radio-button-wrapper]:!leading-[42px]"
          />
          </ConfigProvider>
          {result !== 'not_executed' && (
            <Button
              type="link"
              htmlType="button"
              size="small"
              className="!h-11 !px-0"
              disabled={saving}
              onClick={() => onDraft({ result: 'not_executed' })}
            >
              {u.markNotExecuted}
            </Button>
          )}
        </div>
      )}

      {canEditComment ? (
        <div>
          <EvidenceRichEditor
            aria-label={u.comment}
            placeholder={u.commentPlaceholder}
            value={commentHtml}
            onChange={html => onDraft({ notesHtml: html })}
            showMarkers={false}
            showImageUpload={false}
            showTables={false}
            // Sin formato, dictado en la cabecera: igual que el formulario de comentarios.
            showFormatting={false}
            dictationPlacement="header"
            headerLabel={<span className="text-sm font-medium text-qa-text">{u.comment}</span>}
            minHeightClassName="min-h-[120px]"
            voiceSessionKey={`observation-widget-uat-${item.documentId}`}
            disabled={saving}
            imageRequest={imageRequest}
            inlineActions={
              canCapture ? (
                <span id={uatCaptureButtonId(item.documentId)} className="inline-flex">
                  <ScreenshotCaptureButton
                    screenshot={null}
                    status={captureStatus}
                    supported={captureSupported}
                    disabled={saving}
                    onCapture={onCapture}
                    t={t}
                  />
                </span>
              ) : undefined
            }
            inlineStatus={canCapture ? <ScreenshotStatus screenshot={null} status={captureStatus} supported={captureSupported} t={captureT} /> : undefined}
          />
        </div>
      ) : (
        <section>
          <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-qa-secondary">{u.comment}</h3>
          {hasUatRichContent(commentHtml) ? <UatRichText value={commentHtml} /> : <p className="m-0 text-sm text-qa-secondary">{u.noComment}</p>}
        </section>
      )}

      {error && <Alert type="error" showIcon title={u.errors[error]} />}

      {(canEditResult || canEditComment) && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="primary" htmlType="button" size="large" className="!h-11" loading={saving} disabled={!dirty || saving} onClick={onSave}>
            {saving ? u.saving : u.save}
          </Button>
          <span role="status" aria-live="polite" className="text-sm text-qa-text">
            {justSaved && (
              <>
                <CheckCircleFilled className="mr-1 text-qa-success" aria-hidden />
                {u.saved}
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
