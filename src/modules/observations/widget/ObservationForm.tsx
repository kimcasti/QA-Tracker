import { CheckCircleOutlined, CloseOutlined, ExclamationCircleFilled, ExclamationCircleOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { Button, Form, Input, Segmented, Tooltip, type FormProps } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import EvidenceRichEditor from '../../../components/EvidenceRichEditor';
import { hasMeaningfulEvidenceContent } from '../../../utils/evidenceRichText';
import { OBSERVATION_LIMITS, type ObservationResult } from '../types/contract';
import type { ObservationShortcut } from '../embed/types';
import ContextDisclosureDrawer from './ContextDisclosure';
import { buildDraft, buildSubmitForm, resolveShortcutNote, type FormState } from './formLogic';
import { widgetMessages } from './messages';
import ScreenshotEditor from './annotate/ScreenshotEditor';
import type { Shape } from './annotate/types';
import { ScreenshotCaptureButton, ScreenshotPreview, ScreenshotStatus, type CaptureStatus } from './ScreenshotField';
import ShortcutChips from './ShortcutChips';
import SuccessState from './SuccessState';
import type { HostBridge } from './useHostBridge';

type FormValues = Omit<FormState, 'category'>;

const FORM_NAME = 'observation';
const DRAFT_DEBOUNCE_MS = 400;

function focusById(id: string) {
  document.getElementById(id)?.focus();
}

export default function ObservationForm({ bridge }: { bridge: HostBridge }) {
  const { init, context } = bridge;
  const lang = init?.lang === 'en' ? 'en' : 'es';
  const t = widgetMessages(lang);
  const [form] = Form.useForm<FormValues>();
  const result = Form.useWatch('result', form) ?? 'observation';
  // `category` no es un campo registrado del Form (no hay Form.Item con ese nombre), así que
  // vive en estado de React; el ref evita leer un valor viejo desde el borrador con debounce.
  const [category, setCategoryState] = useState<string | undefined>(undefined);
  const categoryRef = useRef<string | undefined>(undefined);
  const setCategory = useCallback((value: string | undefined) => {
    categoryRef.current = value;
    setCategoryState(value);
  }, []);

  // `screenshot` es lo que se envía (siempre la imagen aplanada). La original sin editar y las
  // formas solo viven en memoria de este iframe para poder reabrir el editor; no salen de aquí.
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [captureSource, setCaptureSource] = useState<{ original: string; shapes: Shape[] } | null>(null);
  const [editing, setEditing] = useState(false);
  const wasEditing = useRef(false);
  const [captureStatus, setCaptureStatus] = useState<CaptureStatus>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: keyof typeof t.errors; message?: string } | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoButtonRef = useRef<HTMLButtonElement>(null);
  const openInfo = () => setInfoOpen(true);
  const closeInfo = () => {
    setInfoOpen(false);
    setTimeout(() => infoButtonRef.current?.focus(), 0);
  };

  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialized = useRef(false);
  const lastCapture = useRef(0);
  const lastSubmit = useRef(0);
  const lastReporter = useRef(0);

  const flushDraft = useCallback(() => {
    bridge.sendDraft(buildDraft({ ...form.getFieldsValue(), category: categoryRef.current }));
  }, [form, bridge]);

  const scheduleDraft = useCallback(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(flushDraft, DRAFT_DEBOUNCE_MS);
  }, [flushDraft]);

  useEffect(
    () => () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
    },
    [],
  );

  // Restaura borrador / usuario conocido al recibir `init` (una sola vez: el iframe se conserva al cerrar).
  useEffect(() => {
    if (!init || initialized.current) return;
    initialized.current = true;
    const { draft, reporter } = init;
    form.setFieldsValue({
      reporterName: draft?.reporterName || reporter?.name || '',
      reporterEmail: draft?.reporterEmail || reporter?.email || '',
      result: draft?.result ?? 'observation',
      noteHtml: draft?.noteHtml ?? '',
    });
    setCategory(draft?.category);
  }, [init, form, setCategory]);

  // Si la app informa del usuario más tarde, solo rellena lo que esté vacío.
  useEffect(() => {
    const update = bridge.reporterUpdate;
    if (!update || update.seq === lastReporter.current) return;
    lastReporter.current = update.seq;
    const v = form.getFieldsValue();
    form.setFieldsValue({
      reporterName: v.reporterName?.trim() ? v.reporterName : update.reporter.name ?? v.reporterName,
      reporterEmail: v.reporterEmail?.trim() ? v.reporterEmail : update.reporter.email ?? v.reporterEmail,
    });
  }, [bridge.reporterUpdate, form]);

  // Al abrir el panel: foco al primer campo vacío.
  useEffect(() => {
    if (!bridge.openedTick || succeeded) return;
    const v = form.getFieldsValue();
    const id = !v.reporterName?.trim()
      ? `${FORM_NAME}_reporterName`
      : !v.reporterEmail?.trim()
        ? `${FORM_NAME}_reporterEmail`
        : `${FORM_NAME}_noteHtml`;
    const timer = setTimeout(() => focusById(id), 60);
    return () => clearTimeout(timer);
  }, [bridge.openedTick, form, succeeded]);

  // Resultado de la captura (hecha por la página anfitriona).
  useEffect(() => {
    const outcome = bridge.capture;
    if (!outcome || outcome.seq === lastCapture.current) return;
    lastCapture.current = outcome.seq;
    if ('dataUrl' in outcome) {
      setScreenshot(outcome.dataUrl);
      setCaptureSource({ original: outcome.dataUrl, shapes: [] });
      setCaptureStatus('idle');
    } else {
      setCaptureStatus(outcome.error);
    }
  }, [bridge.capture]);

  // Resultado del envío.
  useEffect(() => {
    const outcome = bridge.submitResult;
    if (!outcome || outcome.seq === lastSubmit.current) return;
    lastSubmit.current = outcome.seq;
    setSubmitting(false);
    if (!('code' in outcome)) {
      setSubmitError(null);
      setSucceeded(true);
    } else {
      // Un error nunca borra lo escrito.
      setSubmitError({ code: outcome.code, message: outcome.message });
    }
  }, [bridge.submitResult]);

  // El editor necesita más espacio: pide al anfitrión ampliar el panel y lo devuelve al cerrar o desmontar.
  const { setLayout } = bridge;
  useEffect(() => {
    if (!editing) return;
    setLayout('expanded');
    return () => setLayout('normal');
  }, [editing, setLayout]);

  // Si el panel se cierra y se vuelve a abrir con el editor abierto, el anfitrión lo recoloca en tamaño normal.
  const editingRef = useRef(false);
  editingRef.current = editing;
  useEffect(() => {
    if (bridge.openedTick && editingRef.current) setLayout('expanded');
  }, [bridge.openedTick, setLayout]);

  // Al cerrar el editor, el foco vuelve al botón «Editar captura».
  useEffect(() => {
    if (wasEditing.current && !editing) focusById('obs-edit-capture');
    wasEditing.current = editing;
  }, [editing]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const shortcuts = useMemo(() => init?.shortcuts ?? [], [init]);

  const onShortcut = (shortcut: ObservationShortcut | null) => {
    setCategory(shortcut ? shortcut.id : undefined);
    const noteHtml = resolveShortcutNote(form.getFieldValue('noteHtml'), shortcut, shortcuts);
    if (typeof noteHtml === 'string') {
      form.setFieldsValue({ noteHtml });
      if (noteHtml) setTimeout(() => focusById(`${FORM_NAME}_noteHtml`), 0);
    }
    scheduleDraft();
  };

  const onFinishFailed: FormProps<FormValues>['onFinishFailed'] = ({ errorFields }) => {
    const first = errorFields[0]?.name;
    if (!first) return;
    form.scrollToField(first, { behavior: 'smooth', block: 'center' });
    const id = first.join('_');
    setTimeout(() => focusById(`${FORM_NAME}_${id}`), 120);
  };

  const onCapture = () => {
    setCaptureStatus('capturing');
    bridge.requestCapture();
  };

  const onFinish = (values: FormValues) => {
    if (submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    bridge.submit(buildSubmitForm({ ...values, category: categoryRef.current }, screenshot));
  };

  const registerAnother = () => {
    form.setFieldsValue({ noteHtml: '', result: 'observation' });
    setCategory(undefined);
    setScreenshot(null);
    setCaptureSource(null);
    setEditing(false);
    setCaptureStatus('idle');
    setSubmitError(null);
    setSucceeded(false);
    scheduleDraft();
    setTimeout(() => focusById(`${FORM_NAME}_noteHtml`), 80);
  };

  const renderHeader = (withInfo: boolean) => (
    <header className="flex shrink-0 items-start gap-2 border-b border-slate-200 px-4 py-3">
      <div className="min-w-0 flex-1">
        <h1 className="m-0 text-base font-semibold text-slate-800">{t.title}</h1>
        <p className="m-0 mt-0.5 text-xs leading-snug text-slate-500">{t.subtitle}</p>
      </div>
      {withInfo && (
        <Tooltip title={t.disclosureTitle}>
          <Button
            ref={infoButtonRef}
            type="text"
            htmlType="button"
            aria-label={t.disclosureTitle}
            aria-haspopup="dialog"
            aria-expanded={infoOpen}
            icon={<InfoCircleOutlined />}
            onClick={openInfo}
          />
        </Tooltip>
      )}
    </header>
  );

  if (succeeded) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-white">
        {renderHeader(false)}
        <SuccessState t={t} onAnother={registerAnother} onClose={bridge.close} />
      </div>
    );
  }

  const isOk = result === 'ok';

  const onEditorSave = ({ dataUrl, shapes }: { dataUrl: string; shapes: Shape[] }) => {
    if (!captureSource) return;
    setCaptureSource({ original: captureSource.original, shapes });
    // Sin anotaciones se envía la captura tal cual; con anotaciones, siempre la imagen aplanada.
    setScreenshot(shapes.length ? dataUrl : captureSource.original);
    setEditing(false);
  };

  return (
    <div className="relative h-full">
    <div className="h-full" inert={editing}>
        <Form<FormValues>
          form={form}
          name={FORM_NAME}
          layout="vertical"
          disabled={submitting}
          initialValues={{ result: 'observation', noteHtml: '' }}
          onFinish={onFinish}
          onFinishFailed={onFinishFailed}
          onValuesChange={scheduleDraft}
          autoComplete="off"
          noValidate
          className="flex h-full min-h-0 flex-col bg-white"
        >
          {renderHeader(true)}

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <p className="m-0 mb-2 text-xs text-slate-500">
              {t.requiredLegend.split('*').flatMap((part, i, parts) =>
                i < parts.length - 1
                  ? [part, <span key={i} className="text-red-500" aria-hidden="true">*</span>]
                  : [part],
              )}
            </p>
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
              <Form.Item
                name="reporterName"
                label={t.name}
                rules={[
                  { required: true, whitespace: true, message: t.nameRequired },
                  { max: OBSERVATION_LIMITS.reporterName },
                ]}
                className="!mb-3"
              >
                <Input autoComplete="name" maxLength={OBSERVATION_LIMITS.reporterName} />
              </Form.Item>
              <Form.Item
                name="reporterEmail"
                label={t.email}
                rules={[
                  { required: true, whitespace: true, message: t.emailRequired },
                  { type: 'email', message: t.emailInvalid },
                  { max: OBSERVATION_LIMITS.reporterEmail },
                ]}
                className="!mb-3"
              >
                <Input type="email" autoComplete="email" maxLength={OBSERVATION_LIMITS.reporterEmail} />
              </Form.Item>
            </div>

            <Form.Item name="result" label={t.result} className="!mb-3">
              <Segmented<ObservationResult>
                block
                aria-label={t.result}
                disabled={submitting}
                className="obs-result-segmented"
                options={[
                  { value: 'ok', label: t.resultOk, icon: <CheckCircleOutlined aria-hidden /> },
                  { value: 'observation', label: t.resultObservation, icon: <ExclamationCircleOutlined aria-hidden /> },
                ]}
              />
            </Form.Item>

            {!isOk && <ShortcutChips shortcuts={shortcuts} value={category} onChange={onShortcut} t={t} />}

            <Form.Item
              name="noteHtml"
              dependencies={['result']}
              required={!isOk}
              validateTrigger={['onChange', 'onBlur']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_rule, value?: string) => {
                    const html = value ?? '';
                    if (html.length > OBSERVATION_LIMITS.noteHtml) return Promise.reject(new Error(t.noteTooLarge));
                    if (getFieldValue('result') !== 'ok' && !hasMeaningfulEvidenceContent(html)) {
                      return Promise.reject(new Error(t.noteRequired));
                    }
                    return Promise.resolve();
                  },
                }),
              ]}
              className="!mb-3"
            >
              <EvidenceRichEditor
                aria-label={t.noteLabel}
                placeholder={t.notePlaceholder}
                showMarkers={false}
                showImageUpload={false}
                showTables={false}
                headerLabel={
                  <span className="text-sm text-slate-800">
                    {!isOk && <span className="mr-1 text-red-500" aria-hidden="true">*</span>}
                    {isOk ? t.noteOptional : t.noteLabel}
                  </span>
                }
                // El formato de texto está oculto a propósito en el widget; se recupera quitando
                // `showFormatting={false}`. El dictado y la cámara van junto a la etiqueta.
                showFormatting={false}
                dictationPlacement="header"
                minHeightClassName="min-h-[120px]"
                voiceSessionKey="observation-widget"
                disabled={submitting}
                inlineActions={
                  <ScreenshotCaptureButton
                    screenshot={screenshot}
                    status={captureStatus}
                    supported={init?.captureSupported ?? false}
                    disabled={submitting}
                    onCapture={onCapture}
                    t={t}
                  />
                }
                inlineAttachment={
                  screenshot && (init?.captureSupported ?? false) ? (
                    <ScreenshotPreview
                      screenshot={screenshot}
                      status={captureStatus}
                      supported
                      disabled={submitting}
                      onCapture={onCapture}
                      onRemove={() => {
                        setScreenshot(null);
                        setCaptureSource(null);
                        setCaptureStatus('idle');
                      }}
                      onEdit={() => setEditing(true)}
                      noticeKey={captureSource?.original}
                      t={t}
                    />
                  ) : null
                }
                inlineStatus={
                  <ScreenshotStatus
                    screenshot={screenshot}
                    status={captureStatus}
                    supported={init?.captureSupported ?? false}
                    t={t}
                  />
                }
              />
            </Form.Item>
          </div>

          <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
            <div role="alert" aria-live="assertive">
              {submitError && (
                <div className="mb-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-snug text-red-800">
                  <ExclamationCircleFilled className="mt-0.5 shrink-0 text-red-500" aria-hidden />
                  <p className="m-0 min-w-0 flex-1 break-words">
                    {t.errors[submitError.code]}
                    {submitError.code === 'validation' && submitError.message ? ` ${submitError.message}` : ''}
                  </p>
                  <button
                    type="button"
                    aria-label={t.close}
                    onClick={() => setSubmitError(null)}
                    className="shrink-0 cursor-pointer border-0 bg-transparent p-0.5 text-red-700 focus-visible:outline-2 focus-visible:outline-sky-500"
                  >
                    <CloseOutlined aria-hidden />
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button htmlType="button" size="large" block disabled={false} onClick={bridge.close}>
                {t.close}
              </Button>
              <Button type="primary" htmlType="submit" size="large" block loading={submitting} disabled={!init}>
                {submitting ? t.sending : isOk ? t.sendOk : t.send}
              </Button>
            </div>
          </footer>
        </Form>
    </div>
    <ContextDisclosureDrawer
      open={infoOpen}
      onClose={closeInfo}
      fields={init?.capturedFields ?? []}
      context={context}
      t={t}
      lang={lang}
    />
    {editing && captureSource && (
      <ScreenshotEditor
        original={captureSource.original}
        initialShapes={captureSource.shapes}
        t={t}
        onSave={onEditorSave}
        onCancel={() => setEditing(false)}
      />
    )}
    </div>
  );
}
