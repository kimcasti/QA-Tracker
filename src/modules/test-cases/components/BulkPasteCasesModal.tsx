import { caseTypeOptions } from '../utils/caseAuthoring';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckOutlined, DownOutlined, UpOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Form,
  Input,
  Modal,
  Progress,
  Select,
  Space,
  Steps,
  Tag,
  Typography,
  message,
} from 'antd';
import { Priority, type TestCase } from '../../../types';
import { labelTestType } from '../../../i18n/labels';
import EvidenceRichEditor from '../../../components/EvidenceRichEditor';
import {
  countSteps,
  draftErrors,
  draftFieldHtml,
  draftHasContent,
  draftToTestCase,
  parseBulkPaste,
  type Draft,
} from '../utils/bulkPaste';
import type { BatchResult } from '../utils/saveBatch';


type Props = {
  projectId: string;
  functionalityId: string;
  functionalityName: string;
  existingCases: TestCase[];
  onClose: () => void;
  onSave: (cases: TestCase[], onProgress: (count: number) => void) => Promise<BatchResult>;
};

export function BulkPasteCasesModal({
  projectId,
  functionalityId,
  functionalityName,
  existingCases,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const labels = {
    title: t('planning.bulkPaste.field.title'),
    description: t('planning.bulkPaste.field.description'),
    preconditions: t('planning.bulkPaste.field.preconditions'),
    testSteps: t('planning.bulkPaste.field.testSteps'),
    expectedResult: t('planning.bulkPaste.field.expectedResult'),
  };
  const priorityLabels = {
    [Priority.CRITICAL]: t('planning.bulkPaste.priority.critical'),
    [Priority.HIGH]: t('planning.bulkPaste.priority.high'),
    [Priority.MEDIUM]: t('planning.bulkPaste.priority.medium'),
    [Priority.LOW]: t('planning.bulkPaste.priority.low'),
  };
  const example = t('planning.bulkPaste.example');
  const [source, setSource] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [review, setReview] = useState(false);
  const [edited, setEdited] = useState(false);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [uncertainId, setUncertainId] = useState<string>();
  const busy = useRef(false);
  const highestSavedOrder = useRef(-1);
  const [modal, contextHolder] = Modal.useModal();
  const selected = drafts.filter(draft => draft.selected && !draft.created);
  const createLabel = t('planning.bulkPaste.create', { count: selected.length });
  const hasCreated = drafts.some(draft => draft.created);
  const patch = (id: string, changes: Partial<Draft>) => {
    setEdited(true);
    setDrafts(previous =>
      previous.map(draft => (draft.id === id ? { ...draft, ...changes } : draft)),
    );
  };
  const close = () => {
    if (busy.current) return;
    if (source.trim() && (!drafts.length || drafts.some(draft => !draft.created))) {
      modal.confirm({
        title: t('planning.bulkPaste.discard.title'),
        content: t('planning.bulkPaste.discard.content'),
        okText: t('planning.bulkPaste.discard.ok'),
        cancelText: t('planning.bulkPaste.discard.cancel'),
        onOk: onClose,
      });
    } else onClose();
  };
  const process = () => {
    const run = () => {
      const result = parseBulkPaste(source);
      setDrafts(result.drafts);
      setCollapsedIds([]);
      setWarnings(result.warnings);
      setEdited(false);
      setValidating(false);
      setFeedback(
        result.drafts.length
          ? ''
          : t('planning.bulkPaste.feedback.noCases'),
      );
      setReview(result.drafts.length > 0);
    };
    if (edited)
      modal.confirm({
        title: t('planning.bulkPaste.reprocess.title'),
        content: t('planning.bulkPaste.reprocess.content'),
        okText: t('planning.bulkPaste.reprocess.ok'),
        cancelText: t('planning.bulkPaste.reprocess.cancel'),
        onOk: run,
      });
    else run();
  };
  const save = async () => {
    if (busy.current || uncertainId || !selected.length) return;
    setValidating(true);
    if (selected.some(draft => draftErrors(draft).length)) {
      const invalidIds = new Set(selected.filter(draft => draftErrors(draft).length).map(draft => draft.id));
      setCollapsedIds(previous => previous.filter(id => !invalidIds.has(id)));
      setFeedback(t('planning.bulkPaste.feedback.requiredFields'));
      return;
    }
    busy.current = true;
    setSaving(true);
    setProgress(0);
    setFeedback('');
    const nextOrder =
      Math.max(
        -1,
        highestSavedOrder.current,
        ...existingCases
          .filter(item => item.functionalityId === functionalityId)
          .map((item, index) =>
            typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
              ? item.sortOrder
              : index,
          ),
      ) + 1;
    const cases = selected.map((draft, index) =>
      draftToTestCase(draft, projectId, functionalityId, nextOrder + index),
    );
    try {
      const result = await onSave(cases, setProgress);
      const confirmed = new Set(result.confirmed.map(item => item.localId));
      const updated = drafts.map(draft =>
        confirmed.has(draft.id) ? { ...draft, created: true, selected: false } : draft,
      );
      setDrafts(updated);
      if (confirmed.size) highestSavedOrder.current = nextOrder + confirmed.size - 1;
      if (result.failed) {
        const failed = drafts.find(draft => draft.id === result.failed!.localId);
        setFeedback(
          `${t('planning.bulkPaste.feedback.failedCase', { count: result.confirmed.length, number: failed?.number, message: result.failed.message })} ${result.failed.ambiguous ? t('planning.bulkPaste.feedback.failedAmbiguous') : t('planning.bulkPaste.feedback.failedFix')}`,
        );
        if (result.failed.ambiguous) setUncertainId(result.failed.localId);
      } else if (updated.every(draft => draft.created)) {
        message.success(t('planning.bulkPaste.feedback.created', { count: result.confirmed.length }));
        onClose();
      } else setFeedback(t('planning.bulkPaste.feedback.createdPending', { count: result.confirmed.length }));
    } catch {
      setUncertainId(selected[0].id);
      setFeedback(t('planning.bulkPaste.feedback.uncertain'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={t('planning.bulkPaste.title')}
      width={960}
      onCancel={close}
      mask={{ closable: false }}
      keyboard={!saving}
      closable={!saving}
      footer={[
        <Button key="cancel" disabled={saving} onClick={close}>
          {t('planning.bulkPaste.close')}
        </Button>,
        review ? (
          <Button key="back" disabled={saving} onClick={() => setReview(false)}>
            {t('planning.bulkPaste.viewOriginal')}
          </Button>
        ) : null,
        review ? (
          <Button
            key="save"
            type="primary"
            aria-label={createLabel}
            loading={saving}
            disabled={!selected.length || !!uncertainId}
            onClick={() => void save()}
          >
            {createLabel}
          </Button>
        ) : (
          <Button
            key="process"
            type="primary"
            disabled={!source.trim() || hasCreated || !!uncertainId}
            onClick={process}
          >
            {t('planning.bulkPaste.process')}
          </Button>
        ),
        !review && drafts.length ? (
          <Button key="review" onClick={() => setReview(true)}>
            {t('planning.bulkPaste.backToReview')}
          </Button>
        ) : null,
      ]}
    >
      {contextHolder}
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          {t('planning.bulkPaste.willCreateIn', { name: functionalityName })}
        </Typography.Text>
        <Steps
          size="small"
          current={saving ? 2 : review ? 1 : 0}
          items={[
            { title: t('planning.bulkPaste.step.paste') },
            { title: t('planning.bulkPaste.step.review') },
            { title: t('planning.bulkPaste.step.create') },
          ]}
        />
        {feedback && <Alert role="alert" type="info" showIcon title={feedback} />}
        {warnings.map((warning, index) => (
          <Alert key={index} type="warning" showIcon title={warning} />
        ))}
        {saving && (
          <Progress
            percent={Math.round((progress / Math.max(selected.length, 1)) * 100)}
            format={() => `${progress} / ${selected.length}`}
          />
        )}
        {!review ? (
          <>
            <Typography.Paragraph>
              {t('planning.bulkPaste.pasteHelp')}
            </Typography.Paragraph>
            <Input.TextArea
              aria-label={t('planning.bulkPaste.sourceLabel')}
              value={source}
              onChange={event => setSource(event.target.value)}
              rows={16}
              readOnly={hasCreated || !!uncertainId}
            />
            {(hasCreated || uncertainId) && (
              <Alert
                type="info"
                title={t('planning.bulkPaste.sourceKept')}
              />
            )}
            <Collapse
              items={[
                {
                  key: 'example',
                  label: t('planning.bulkPaste.exampleToggle'),
                  children: <pre style={{ whiteSpace: 'pre-wrap' }}>{example}</pre>,
                },
              ]}
            />
          </>
        ) : (
          <>
            <Checkbox
              disabled={saving || !!uncertainId}
              checked={
                selected.length > 0 &&
                selected.length === drafts.filter(draft => !draft.created).length
              }
              indeterminate={
                selected.length > 0 &&
                selected.length < drafts.filter(draft => !draft.created).length
              }
              onChange={event => {
                setEdited(true);
                setDrafts(previous =>
                  previous.map(draft =>
                    draft.created ? draft : { ...draft, selected: event.target.checked },
                  ),
                );
              }}
            >
              {t('planning.bulkPaste.selectAllPending')}
            </Checkbox>
            {drafts.map(draft => {
              const errors =
                validating && draft.selected && !draft.created ? draftErrors(draft) : [];
              const disabled = saving || draft.created || !!uncertainId;
              const steps = countSteps(draft.testSteps, draft.richFields?.testSteps);
              const collapsed = drafts.length > 1 && collapsedIds.includes(draft.id);
              const tagClassName = '!m-0 !border-0 !bg-transparent !px-1 !py-0 !text-[11px] !leading-5 !text-slate-500';
              const detectionTags = (
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                  <Tag className={tagClassName} aria-label={draftHasContent(draft, 'description') ? t('planning.bulkPaste.tag.descriptionFound') : t('planning.bulkPaste.tag.descriptionMissing')}>
                    {labels.description} {draftHasContent(draft, 'description') ? <CheckOutlined aria-hidden="true" /> : '—'}
                  </Tag>
                  <Tag className={tagClassName} aria-label={draftHasContent(draft, 'preconditions') ? t('planning.bulkPaste.tag.preconditionsFound') : t('planning.bulkPaste.tag.preconditionsMissing')}>
                    {labels.preconditions} {draftHasContent(draft, 'preconditions') ? <CheckOutlined aria-hidden="true" /> : '—'}
                  </Tag>
                  <Tag className={tagClassName} aria-label={steps ? t('planning.bulkPaste.tag.stepsCounted', { count: steps }) : draftHasContent(draft, 'testSteps') ? t('planning.bulkPaste.tag.stepsFound') : t('planning.bulkPaste.tag.stepsMissing')}>
                    {steps ? t('planning.bulkPaste.tag.stepsShort', { count: steps }) : t('planning.bulkPaste.tag.stepsLabel')} {draftHasContent(draft, 'testSteps') ? <CheckOutlined aria-hidden="true" /> : '—'}
                  </Tag>
                  <Tag className={tagClassName} aria-label={draftHasContent(draft, 'expectedResult') ? t('planning.bulkPaste.tag.expectedFound') : t('planning.bulkPaste.tag.expectedMissing')}>
                    {labels.expectedResult} {draftHasContent(draft, 'expectedResult') ? <CheckOutlined aria-hidden="true" /> : '—'}
                  </Tag>
                  <Tag className={tagClassName}>
                    {labelTestType(draft.testType, t)}
                  </Tag>
                  <Tag className={tagClassName}>
                    {priorityLabels[draft.priority]}
                  </Tag>
                </div>
              );
              return (
                <Card
                  key={draft.id}
                  size="small"
                  title={
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pr-2">
                      <span className="text-sm font-semibold text-slate-800">
                        {t('planning.bulkPaste.caseHeading', { number: draft.number, title: draft.title || t('planning.bulkPaste.untitled') })}
                      </span>
                      {detectionTags}
                    </div>
                  }
                  styles={{ body: collapsed ? { display: 'none' } : undefined }}
                  extra={drafts.length > 1 ? (
                    <Button
                      type="text"
                      icon={collapsed ? <DownOutlined /> : <UpOutlined />}
                      aria-label={t(collapsed ? 'planning.bulkPaste.expandCase' : 'planning.bulkPaste.collapseCase', { number: draft.number })}
                      aria-expanded={!collapsed}
                      aria-controls={`${draft.id}-content`}
                      onClick={() => setCollapsedIds(previous => collapsed
                        ? previous.filter(id => id !== draft.id)
                        : [...previous, draft.id])}
                    />
                  ) : undefined}
                >
                  <Space id={`${draft.id}-content`} orientation="vertical" style={{ width: '100%' }}>
                    <Space wrap>
                      <Checkbox
                        disabled={disabled}
                        checked={draft.selected}
                        onChange={event => patch(draft.id, { selected: event.target.checked })}
                      >
                        {t('planning.bulkPaste.selectCase', { number: draft.number })}
                      </Checkbox>
                      {draft.created ? (
                        <Tag color="green">{t('planning.bulkPaste.created')}</Tag>
                      ) : (
                        <Button
                          danger
                          disabled={disabled}
                          onClick={() => {
                            setEdited(true);
                            setDrafts(previous => previous.filter(item => item.id !== draft.id));
                          }}
                        >
                          {t('planning.bulkPaste.deleteCase', { number: draft.number })}
                        </Button>
                      )}
                    </Space>
                    {draft.warnings.map((warning, index) => (
                      <Alert key={index} type="warning" title={warning} />
                    ))}
                    {Object.entries(labels).map(([key, label]) => {
                      const field = key as keyof typeof labels;
                      const invalid = errors.includes(field as (typeof errors)[number]);
                      const id = `${draft.id}-${field}`;
                      return (
                        <Form.Item
                          key={field}
                          label={<label htmlFor={id}>{label}</label>}
                          required={['title', 'testSteps', 'expectedResult'].includes(field)}
                          className="!mb-4 !block [&_.ant-form-item-control]:!block [&_.ant-form-item-control-input]:!min-h-0 [&_.ant-form-item-label>label]:!justify-start [&_.ant-form-item-label]:!block [&_.ant-form-item-label]:!w-full [&_.ant-form-item-label]:!pb-1 [&_.ant-form-item-label]:!text-left [&_.ant-form-item-row]:!block"
                          validateStatus={invalid ? 'error' : undefined}
                          help={
                            invalid
                              ? <span id={`${id}-error`}>{t('planning.bulkPaste.fieldMissing', { number: draft.number, field: label.toLowerCase() })}</span>
                              : undefined
                          }
                        >
                          {field === 'title' ? (
                            <Input
                              id={id}
                              value={draft[field]}
                              disabled={disabled}
                              onChange={event => patch(draft.id, { [field]: event.target.value })}
                            />
                          ) : (
                            <EvidenceRichEditor
                              id={id}
                              aria-label={label}
                              aria-describedby={invalid ? `${id}-error` : undefined}
                              aria-invalid={invalid}
                              voiceSessionKey={id}
                              value={draftFieldHtml(draft, field)}
                              disabled={disabled}
                              showMarkers={false}
                              showImageUpload={false}
                              placeholder={t('planning.bulkPaste.fieldPlaceholder', { field: label.toLowerCase() })}
                              autoSize
                              onChange={value => {
                                setEdited(true);
                                setDrafts(previous => previous.map(item => item.id === draft.id
                                  ? { ...item, [field]: value, richFields: { ...item.richFields, [field]: true } }
                                  : item));
                              }}
                            />
                          )}
                        </Form.Item>
                      );
                    })}
                    <Space wrap>
                      <span>{t('planning.bulkPaste.testType')}</span>
                      <Select
                        aria-label={t('planning.bulkPaste.testTypeOfCase', { number: draft.number })}
                        disabled={disabled}
                        value={draft.testType}
                        style={{ minWidth: 150 }}
                        options={caseTypeOptions(undefined, t)}
                        onChange={testType => patch(draft.id, { testType })}
                      />
                      <span>{t('planning.bulkPaste.priority.label')}</span>
                      <Select
                        aria-label={t('planning.bulkPaste.priorityOfCase', { number: draft.number })}
                        disabled={disabled}
                        value={draft.priority}
                        style={{ minWidth: 120 }}
                        options={Object.values(Priority).map(value => ({
                          value,
                          label: priorityLabels[value],
                        }))}
                        onChange={priority => patch(draft.id, { priority })}
                      />
                    </Space>
                  </Space>
                </Card>
              );
            })}
            {!drafts.length && (
              <Alert
                type="info"
                title={t('planning.bulkPaste.noCasesLeft')}
              />
            )}
          </>
        )}
      </Space>
    </Modal>
  );
}
