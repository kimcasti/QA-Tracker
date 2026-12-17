import { Button } from 'antd';
import { InboxOutlined, UndoOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatArchivedDate } from '../utils/projectArchive';

interface ArchivedProjectBannerProps {
  archivedAt?: string | null;
  /** Solo quien puede archivar/recuperar (Owner y QA Lead) ve el botón. */
  canRestore: boolean;
  restoring?: boolean;
  onRestore: () => void;
}

/** Franja fija sobre el contenido de un proyecto archivado: se puede consultar, no editar. */
export function ArchivedProjectBanner({
  archivedAt,
  canRestore,
  restoring = false,
  onRestore,
}: ArchivedProjectBannerProps) {
  const { t } = useTranslation();
  const date = formatArchivedDate(archivedAt);

  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-qa-border bg-qa-accent-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <InboxOutlined aria-hidden className="mt-0.5 text-base text-qa-primary" />
        <p className="m-0 text-sm font-medium text-qa-text">
          {date ? t('project.archived.banner', { date }) : t('project.archived.banner_no_date')}
        </p>
      </div>
      {canRestore ? (
        <Button
          icon={<UndoOutlined />}
          loading={restoring}
          onClick={onRestore}
          className="!h-11 w-full shrink-0 sm:!h-9 sm:w-auto"
        >
          {t('project.archived.restore')}
        </Button>
      ) : null}
    </div>
  );
}
