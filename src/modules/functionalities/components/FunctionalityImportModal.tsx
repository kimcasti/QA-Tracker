import { DownloadOutlined, InboxOutlined } from '@ant-design/icons';
import { Alert, Button, Collapse, Modal, Tag, Upload, message } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FUNCTIONALITY_IMPORT_COLUMNS,
  importColumnHeader,
  type FunctionalityImportColumn,
} from '../../../utils/functionalityImportColumns';
import {
  describeImportColumn,
  downloadFunctionalityImportTemplate,
  type FunctionalityImportContext,
} from '../../../utils/functionalityImportTemplate';

type Props = FunctionalityImportContext & {
  open: boolean;
  isImporting: boolean;
  /** Problema de estructura del último archivo elegido. */
  error: string | null;
  onFile: (file: File) => boolean;
  onClose: () => void;
};

type ColumnHelpRow = {
  key: string;
  header: string;
  accept: string;
  empty: string;
  required: boolean;
};

/** Columna | Qué poner | Si la dejas vacía, a partir de `sm`. */
const HELP_GRID = 'sm:grid sm:grid-cols-[10rem_minmax(0,1.6fr)_minmax(0,1fr)] sm:gap-3';

/**
 * Una fila por columna importable; las de un mismo grupo comparten fila.
 * Las obligatorias van primero y el resto conserva el orden del catálogo.
 */
function buildHelpRows(groupText: (group: string, field: 'accept' | 'empty') => string): ColumnHelpRow[] {
  const seen = new Set<string>();
  const rows = FUNCTIONALITY_IMPORT_COLUMNS.filter(column => column.inTemplate).flatMap<ColumnHelpRow>(column => {
    const { group } = column;
    if (!group) {
      return [{ key: column.id, required: Boolean(column.required), ...describeImportColumn(column) }];
    }
    if (seen.has(group)) return [];
    seen.add(group);
    const members = FUNCTIONALITY_IMPORT_COLUMNS.filter(
      (item: FunctionalityImportColumn) => item.group === group,
    );
    return [
      {
        key: group,
        header: members.map(importColumnHeader).join(', '),
        accept: groupText(group, 'accept'),
        empty: groupText(group, 'empty'),
        required: false,
      },
    ];
  });
  return rows.sort((a, b) => Number(b.required) - Number(a.required));
}

export function FunctionalityImportModal({
  open,
  isImporting,
  error,
  onFile,
  onClose,
  modules,
  sprints,
  roles,
}: Props) {
  const { t } = useTranslation();
  const [isDownloading, setIsDownloading] = useState(false);

  const rows = buildHelpRows((group, field) =>
    t(`planning.fn.import.group.${group}.${field}`, {
      yes: t('planning.common.yes'),
      no: t('planning.common.no'),
    }),
  );

  const columnsTitle = t('planning.fn.import.modal.columnsTitle');
  const acceptLabel = t('planning.fn.import.template.table.accept');
  const emptyLabel = t('planning.fn.import.template.table.empty');

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadFunctionalityImportTemplate({ modules, sprints, roles });
      message.success(t('planning.fn.import.modal.downloadDone'));
    } catch (err) {
      console.error('Template download error:', err);
      message.error(t('planning.fn.import.modal.downloadError'));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('planning.fn.import.modal.title')}
      width="min(820px, calc(100vw - 32px))"
      onCancel={onClose}
      footer={<Button onClick={onClose}>{t('planning.cases.cancel')}</Button>}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 text-qa-text">{t('planning.fn.import.modal.intro')}</p>

        <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-qa-border bg-qa-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0 text-sm text-qa-text">{t('planning.fn.import.modal.templateHelp')}</p>
          <Button
            className="!h-11 shrink-0"
            icon={<DownloadOutlined />}
            loading={isDownloading}
            onClick={() => void handleDownload()}
          >
            {t('planning.fn.import.modal.download')}
          </Button>
        </div>

        {error ? <Alert role="alert" type="error" showIcon title={error} /> : null}

        <Upload.Dragger
          accept=".xlsx,.xls,.csv,.txt"
          showUploadList={false}
          beforeUpload={file => {
            onFile(file);
            return false;
          }}
          disabled={isImporting}
        >
          <div className="flex items-center justify-center gap-3 px-2 text-left">
            <InboxOutlined aria-hidden="true" className="shrink-0 text-3xl text-qa-secondary" />
            <div className="min-w-0">
              <p className="m-0 text-base font-semibold text-qa-text">
                {t('planning.fn.import.modal.drop')}
              </p>
              <p className="m-0 text-sm text-qa-secondary">{t('planning.fn.import.modal.formats')}</p>
            </div>
          </div>
        </Upload.Dragger>

        <section className="min-w-0">
          <h3 className="m-0 mb-2 text-sm font-semibold text-qa-text">{columnsTitle}</h3>
          <div
            role="region"
            aria-label={columnsTitle}
            tabIndex={0}
            className="overflow-x-hidden rounded-lg border border-qa-border text-sm break-words text-qa-text focus-visible:outline-2 focus-visible:outline-qa-accent sm:max-h-80 sm:overflow-y-auto"
          >
            {/* Cabecera solo visual: cada dato lleva su rótulo, oculto a la vista desde `sm`. */}
            <div
              aria-hidden="true"
              className={`sticky top-0 hidden border-b border-qa-border bg-qa-accent-soft px-3 py-2 font-semibold ${HELP_GRID}`}
            >
              <span>{t('planning.fn.import.template.table.column')}</span>
              <span>{acceptLabel}</span>
              <span>{emptyLabel}</span>
            </div>
            <ul className="m-0 list-none divide-y divide-qa-border p-0">
              {rows.map(row => (
                <li key={row.key} className={`flex flex-col gap-2 px-3 py-2 ${HELP_GRID}`}>
                  <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
                    <span className="font-semibold text-qa-text">{row.header}</span>
                    {row.required ? (
                      <Tag variant="filled" className="!m-0 !bg-qa-accent-soft !text-qa-primary">
                        {t('planning.fn.import.modal.required')}
                      </Tag>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs text-qa-secondary sm:sr-only">{acceptLabel}</span>
                    {row.accept}
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs text-qa-secondary sm:sr-only">{emptyLabel}</span>
                    {row.empty}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Collapse
          ghost
          items={[
            {
              key: 'jira',
              label: t('planning.fn.import.modal.jiraTitle'),
              children: <p className="m-0 text-sm text-qa-text">{t('planning.fn.import.modal.jiraBody')}</p>,
            },
          ]}
        />
      </div>
    </Modal>
  );
}
