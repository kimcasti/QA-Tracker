import VoiceTextArea from './VoiceTextArea';
import { Button, Card, Form, Input, Modal, Select, Space, Table, Tag, Typography, Upload, message } from 'antd';
import { BugOutlined, DeleteOutlined, EditOutlined, PlusOutlined, MinusOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { labelBugOrigin, labelBugStatus, labelSeverity } from '../i18n/labels';
import { formatDate } from '../i18n/format';
import dayjs from 'dayjs';
import { useBugs } from '../modules/bugs/hooks/useBugs';
import { BugOrigin, BugStatus, Severity, type QABug } from '../types';
import { qaPalette } from '../theme/palette';
import { bugStatusColors, softTagStyle } from '../theme/statusStyles';
import { normalizeEvidenceHtml, stripHtmlToText } from '../utils/evidenceRichText';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { readFileAsDataUrl, validateInlineImageFile } from '../utils/uploadValidation';

const { Text } = Typography;

function renderRichTextContent(value?: string | null) {
  const normalizedHtml = normalizeEvidenceHtml(value);
  const plainText = stripHtmlToText(value);

  if (!normalizedHtml || !plainText) {
    return <p className="mt-1 text-sm text-slate-500">-</p>;
  }

  return (
    <div
      className="qa-rich-text-content mt-1 text-sm text-slate-700"
      dangerouslySetInnerHTML={{ __html: normalizedHtml }}
    />
  );
}

function formatOriginLabel(record: QABug) {
  const showCycleId =
    record.cycleId &&
    (record.origin === BugOrigin.REGRESSION_CYCLE || record.origin === BugOrigin.SMOKE_CYCLE);

  const origin = labelBugOrigin(record.origin);
  return showCycleId ? `${origin} - ${record.cycleId}` : origin;
}

function renderTraceabilityTag(label: string, value?: string) {
  if (!value?.trim()) return null;

  return (
    <Tag className="m-0 rounded-md border-slate-200 bg-white text-[11px] text-slate-600">
      {label}: {value}
    </Tag>
  );
}

export default function BugHistoryView({ projectId }: { projectId?: string }) {
  const { t } = useTranslation();
  const { data: bugsData = [], save: saveBug } = useBugs(projectId);
  const { isViewer } = useWorkspaceAccess();
  const bugs = Array.isArray(bugsData) ? bugsData : [];

  const [searchText, setSearchText] = useState('');
  const [originFilter, setOriginFilter] = useState<BugOrigin | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<BugStatus | undefined>(undefined);
  const [editingBug, setEditingBug] = useState<QABug | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editingEvidenceImage, setEditingEvidenceImage] = useState<string | undefined>(undefined);
  const [editForm] = Form.useForm<QABug>();

  const filteredBugs = useMemo(() => {
    return bugs.filter(bug => {
      const search = searchText.trim().toLowerCase();
      const matchesSearch =
        !search ||
        bug.internalBugId.toLowerCase().includes(search) ||
        (bug.externalBugId || '').toLowerCase().includes(search) ||
        bug.title.toLowerCase().includes(search) ||
        bug.functionalityName.toLowerCase().includes(search) ||
        bug.module.toLowerCase().includes(search);

      const matchesOrigin = !originFilter || bug.origin === originFilter;
      const matchesStatus = !statusFilter || bug.status === statusFilter;

      return matchesSearch && matchesOrigin && matchesStatus;
    });
  }, [bugs, originFilter, searchText, statusFilter]);

  const handleOpenEdit = (bug: QABug) => {
    setEditingBug(bug);
    setEditingEvidenceImage(bug.evidenceImage || undefined);
    editForm.setFieldsValue({
      internalBugId: bug.internalBugId,
      externalBugId: bug.externalBugId,
      title: bug.title,
      description: bug.description,
      severity: bug.severity,
      bugLink: bug.bugLink,
      status: bug.status,
    } as any);
  };

  const handleCloseEdit = () => {
    setEditingBug(null);
    setEditingEvidenceImage(undefined);
    editForm.resetFields();
  };

  const handleEvidenceUpload = async (file: File) => {
    if (!validateInlineImageFile(file)) return false;

    try {
      const base64 = await readFileAsDataUrl(file);
      setEditingEvidenceImage(base64 || undefined);
      message.success(t('reports.bugHistory.evidenceUpdated'));
    } catch (error) {
      console.error('Failed to read bug evidence image:', error);
      message.error(t('reports.bugHistory.imageLoadError'));
    }

    return false;
  };

  const handleSaveEdit = async () => {
    if (!editingBug) return;

    try {
      const values = await editForm.validateFields();
      setIsSavingEdit(true);

      await saveBug({
        ...editingBug,
        externalBugId: values.externalBugId?.trim() || undefined,
        title: values.title.trim(),
        description: values.description?.trim() || undefined,
        severity: values.severity,
        bugLink: values.bugLink?.trim() || undefined,
        evidenceImage: editingEvidenceImage,
        status: values.status,
        updatedAt: dayjs().toISOString(),
      });

      message.success(t('reports.bugHistory.updated'));
      handleCloseEdit();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      message.error(t('reports.bugHistory.saveError'));
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl qa-surface-card">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex w-full flex-col gap-1.5 sm:w-auto">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {t('reports.bugHistory.search')}
            </span>
            <Input
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder={t('reports.bugHistory.searchPlaceholder')}
              className="!w-full sm:!w-72 h-10 rounded-lg"
              value={searchText}
              onChange={event => setSearchText(event.target.value)}
            />
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-auto">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {t('reports.bugHistory.origin')}
            </span>
            <Select
              allowClear
              placeholder={t('reports.common.all')}
              className="!w-full sm:!w-52 h-10"
              value={originFilter}
              onChange={setOriginFilter}
              options={Object.values(BugOrigin).map(origin => ({ label: labelBugOrigin(origin, t), value: origin }))}
            />
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-auto">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {t('reports.bugHistory.status')}
            </span>
            <Select
              allowClear
              placeholder={t('reports.common.all')}
              className="!w-full sm:!w-40 h-10"
              value={statusFilter}
              onChange={setStatusFilter}
              options={Object.values(BugStatus).map(status => ({ label: labelBugStatus(status, t), value: status }))}
            />
          </div>
        </div>
      </Card>

      <Card
        className="rounded-2xl qa-surface-card"
        title={
          <div className="flex items-center gap-2">
            <BugOutlined style={{ color: qaPalette.functionalityStatus.failed }} />
            <span className="font-bold text-slate-800">{t('reports.bugHistory.title')}</span>
            <Tag className="m-0 rounded-full bg-slate-100 border-slate-200 text-slate-600">
              {filteredBugs.length}
            </Tag>
          </div>
        }
      >
        <Table
          rowKey="internalBugId"
          dataSource={filteredBugs}
          pagination={{ pageSize: 8 }}
          tableLayout="auto"
          scroll={{ x: 'max-content' }}
          expandable={{
            expandedRowRender: (record: QABug) => (
              <div className="rounded-xl bg-slate-50 p-5">
                <div className="mb-4">
                  <Text strong>{t('reports.bugHistory.technicalTraceability')}</Text>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {renderTraceabilityTag(t('reports.bugHistory.tagTestRun'), record.testRunId)}
                    {renderTraceabilityTag(t('reports.bugHistory.tagExecution'), record.executionId)}
                    {renderTraceabilityTag(t('reports.bugHistory.tagTestCase'), record.testCaseId)}
                    {renderTraceabilityTag(t('reports.bugHistory.tagCase'), record.testCaseTitle)}
                    {renderTraceabilityTag(t('reports.bugHistory.tagCycle'), record.cycleId)}
                  </div>
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <Text strong>{t('reports.bugHistory.descriptionLabel')}</Text>
                    {renderRichTextContent(record.description)}
                  </div>
                  <div>
                    <Text strong>{t('reports.bugHistory.evidenceLabel')}</Text>
                    {record.evidenceImage ? (
                      <div className="mt-2">
                        <img
                          src={record.evidenceImage}
                          alt={t('reports.bugHistory.evidenceAlt', { id: record.internalBugId })}
                          className="max-h-72 rounded-xl border border-slate-200"
                        />
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">-</p>
                    )}
                  </div>
                </div>
              </div>
            ),
            expandIcon: ({ expanded, onExpand, record }) => (
              <button
                type="button"
                aria-label={expanded ? t('reports.bugHistory.hideDetail') : t('reports.bugHistory.showDetail')}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-sky-300 hover:text-sky-600"
                onClick={event => onExpand(record, event)}
              >
                {expanded ? (
                  <MinusOutlined className="text-[10px]" />
                ) : (
                  <PlusOutlined className="text-[10px]" />
                )}
              </button>
            ),
          }}
          columns={[
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.colBug')}
                </span>
              ),
              key: 'bug',
              width: '24%',
              render: (_, record: QABug) => (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Text strong className="text-slate-800">
                      {record.title}
                    </Text>
                    {record.severity && (
                      <Tag
                        className="m-0 text-[11px] font-black uppercase border-none px-1.5 rounded-sm"
                        style={{ backgroundColor: qaPalette.text, color: qaPalette.card }}
                      >
                        {labelSeverity(record.severity, t)}
                      </Tag>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {record.bugLink ? (
                      <a
                        href={record.bugLink}
                        target="_blank"
                        rel="noreferrer"
                        onClick={event => event.stopPropagation()}
                      >
                        <Tag className="m-0 cursor-pointer rounded-md border-slate-200 bg-slate-100 text-slate-600">
                          {record.internalBugId}
                        </Tag>
                      </a>
                    ) : (
                      <Tag className="m-0 rounded-md bg-slate-100 border-slate-200 text-slate-600">
                        {record.internalBugId}
                      </Tag>
                    )}
                    {record.externalBugId && (
                      record.bugLink ? (
                        <a
                          key={`${record.internalBugId}-external`}
                          href={record.bugLink}
                          target="_blank"
                          rel="noreferrer"
                          onClick={event => event.stopPropagation()}
                        >
                          <Tag
                            className="m-0 cursor-pointer rounded-md"
                            style={softTagStyle(qaPalette.functionalityStatus.failed)}
                          >
                            {record.externalBugId}
                          </Tag>
                        </a>
                      ) : (
                        <Tag
                          className="m-0 rounded-md"
                          style={softTagStyle(qaPalette.functionalityStatus.failed)}
                        >
                          {record.externalBugId}
                        </Tag>
                      )
                    )}
                  </div>
                </div>
              ),
            },
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.colTraceability')}
                </span>
              ),
              key: 'traceability',
              width: '20%',
              render: (_, record: QABug) => (
                <div className="min-w-0">
                  <div className="font-semibold text-slate-700">{record.functionalityName}</div>
                  <div className="text-xs text-slate-500">
                    {record.functionalityId} • {record.module}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {record.testRunId ? (
                      <Tag className="m-0 rounded-md border-sky-200 bg-sky-50 text-[11px] text-sky-700">
                        {t('reports.bugHistory.tagTestRun')}
                      </Tag>
                    ) : null}
                    {record.executionId ? (
                      <Tag className="m-0 rounded-md border-cyan-200 bg-cyan-50 text-[11px] text-cyan-700">
                        {t('reports.bugHistory.tagExecution')}
                      </Tag>
                    ) : null}
                    {record.testCaseId ? (
                      <Tag className="m-0 rounded-md border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700">
                        {t('reports.bugHistory.tagTestCase')}
                      </Tag>
                    ) : null}
                    {!record.testRunId && record.cycleId ? (
                      <Tag className="m-0 rounded-md border-slate-200 bg-slate-100 text-[11px] text-slate-600">
                        {t('reports.bugHistory.tagLegacyCycle')}
                      </Tag>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {record.sprint || t('reports.common.noSprint')}
                    {record.cycleId ? ` • ${record.cycleId}` : ''}
                  </div>
                </div>
              ),
            },
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.origin')}
                </span>
              ),
              dataIndex: 'origin',
              key: 'origin',
              width: '17%',
              render: (_: BugOrigin, record: QABug) => (
                <Tag className="m-0 rounded-full bg-slate-100 border-slate-200 text-slate-600">
                  {formatOriginLabel(record)}
                </Tag>
              ),
            },
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.colDetected')}
                </span>
              ),
              key: 'detectedAt',
              width: '12%',
              render: (_, record: QABug) => (
                <div>
                  <div className="text-sm font-medium text-slate-700">
                    {formatDate(record.detectedAt, 'short')}
                  </div>
                  <div className="text-xs text-slate-400">
                    {record.reportedBy || t('reports.bugHistory.noOwner')}
                  </div>
                </div>
              ),
            },
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.status')}
                </span>
              ),
              key: 'status',
              width: '16%',
              render: (_, record: QABug) => (
                <Space orientation="vertical" size={6}>
                  <Tag
                    className="m-0 rounded-full px-3 font-bold uppercase text-[11px]"
                    style={softTagStyle(bugStatusColors[record.status])}
                  >
                    {labelBugStatus(record.status, t)}
                  </Tag>
                  <Select
                    size="small"
                    className="w-full max-w-[164px]"
                    value={record.status}
                    disabled={record.status === BugStatus.RESOLVED || isViewer}
                    onChange={async status => {
                      await saveBug({ ...record, status, updatedAt: dayjs().toISOString() });
                      message.success(t('reports.bugHistory.statusUpdated', { status: labelBugStatus(status, t) }));
                    }}
                    options={Object.values(BugStatus).map(status => ({
                      label: labelBugStatus(status, t),
                      value: status,
                    }))}
                  />
                </Space>
              ),
            },
            {
              title: (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  {t('reports.bugHistory.colAction')}
                </span>
              ),
              key: 'actions',
              width: '11%',
              render: (_, record: QABug) => (
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenEdit(record)}
                  disabled={isViewer}
                  className="w-full rounded-lg border-slate-200 px-3 text-slate-600 font-semibold"
                >
                  {t('reports.bugHistory.edit')}
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={<span className="text-lg font-bold text-slate-800">{t('reports.bugHistory.editTitle')}</span>}
        open={Boolean(editingBug)}
        onCancel={handleCloseEdit}
        onOk={() => void handleSaveEdit()}
        okText={t('reports.bugHistory.saveChanges')}
        cancelText={t('reports.common.cancel')}
        confirmLoading={isSavingEdit}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" className="mt-4">
          <Form.Item name="internalBugId" label={t('reports.bugHistory.internalId')}>
            <Input disabled className="h-10 rounded-lg" />
          </Form.Item>

          <Form.Item name="externalBugId" label={t('reports.bugHistory.externalId')}>
            <Input placeholder={t('reports.bugHistory.externalIdPlaceholder')} className="h-10 rounded-lg" />
          </Form.Item>

          <Form.Item
            name="title"
            label={t('reports.bugHistory.titleLabel')}
            rules={[{ required: true, message: t('reports.bugHistory.titleRequired') }]}
          >
            <Input placeholder={t('reports.bugHistory.titlePlaceholder')} className="h-10 rounded-lg" />
          </Form.Item>

          <Form.Item name="description" label={t('reports.bugHistory.descriptionField')}>
            <VoiceTextArea voiceSessionKey={editingBug?.internalBugId || 'new'}
              rows={4}
              className="rounded-lg"
              placeholder={t('reports.bugHistory.descriptionPlaceholder')}
            />
          </Form.Item>

          <Form.Item label={t('reports.bugHistory.evidenceField')}>
            <div className="space-y-3">
              {editingEvidenceImage ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img
                    src={editingEvidenceImage}
                    alt={t('reports.bugHistory.evidenceImageAlt')}
                    className="max-h-64 w-full object-contain bg-white"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
                  {t('reports.bugHistory.noEvidenceImage')}
                </div>
              )}

              <Space wrap>
                <Upload
                  accept=".png,.jpg,.jpeg,.webp"
                  beforeUpload={handleEvidenceUpload}
                  showUploadList={false}
                >
                  <Button icon={<UploadOutlined />} className="rounded-lg border-slate-200">
                    {editingEvidenceImage ? t('reports.bugHistory.replaceImage') : t('reports.bugHistory.uploadImage')}
                  </Button>
                </Upload>

                {editingEvidenceImage ? (
                  <Button
                    icon={<DeleteOutlined />}
                    onClick={() => setEditingEvidenceImage(undefined)}
                    className="rounded-lg border-rose-200 text-rose-600"
                  >
                    {t('reports.bugHistory.removeImage')}
                  </Button>
                ) : null}
              </Space>
            </div>
          </Form.Item>

          <Form.Item name="severity" label={t('reports.bugHistory.severity')}>
            <Select
              allowClear
              placeholder={t('reports.bugHistory.severityPlaceholder')}
              options={Object.values(Severity).map(severity => ({
                label: labelSeverity(severity, t),
                value: severity,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="bugLink"
            label={t('reports.bugHistory.bugLink')}
            rules={[{ type: 'url', warningOnly: true, message: t('reports.bugHistory.urlInvalid') }]}
          >
            <Input placeholder="https://jira.atlassian.net/browse/..." className="h-10 rounded-lg" />
          </Form.Item>

          <Form.Item
            name="status"
            label={t('reports.bugHistory.status')}
            rules={[{ required: true, message: t('reports.bugHistory.statusRequired') }]}
          >
            <Select
              options={Object.values(BugStatus).map(status => ({
                label: labelBugStatus(status, t),
                value: status,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
