import { Alert, Button, Empty, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import type { Project } from '../../types';
import { ProjectEnvironmentAccounts } from './ProjectEnvironmentAccounts';

type Props = {
  project: Pick<Project, 'documentId' | 'environments'>;
  isLoading: boolean;
  isError: boolean;
  accountCount: number;
  onRetry: () => void;
  /** Sin esta función (usuario viewer) no se ofrece el botón de editar. */
  onEdit?: () => void;
};

/** Contenido de la pestaña «Cuentas de prueba» según el estado de la consulta. */
export function ProjectAccountsPanel({
  project,
  isLoading,
  isError,
  accountCount,
  onRetry,
  onEdit,
}: Props) {
  const { t } = useTranslation();
  if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;

  if (isError) {
    return (
      <Alert
        type="warning"
        showIcon
        className="rounded-2xl"
        title={t('project.about.accounts.load_error')}
        action={
          <Button size="small" className="!h-11 sm:!h-6" onClick={onRetry}>
            {t('project.about.retry')}
          </Button>
        }
      />
    );
  }

  if (accountCount === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t('project.about.accounts.empty')}
      >
        {onEdit ? <Button onClick={onEdit}>{t('project.about.accounts.edit_project')}</Button> : null}
      </Empty>
    );
  }

  return <ProjectEnvironmentAccounts project={project} />;
}
