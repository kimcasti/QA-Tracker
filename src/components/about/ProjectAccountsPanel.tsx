import { Alert, Button, Empty, Skeleton } from 'antd';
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
  if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;

  if (isError) {
    return (
      <Alert
        type="warning"
        showIcon
        className="rounded-2xl"
        title="No pudimos cargar las cuentas de prueba."
        action={
          <Button size="small" className="!h-11 sm:!h-6" onClick={onRetry}>
            Reintentar
          </Button>
        }
      />
    );
  }

  if (accountCount === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Este proyecto aún no tiene cuentas de prueba."
      >
        {onEdit ? <Button onClick={onEdit}>Editar proyecto</Button> : null}
      </Empty>
    );
  }

  return <ProjectEnvironmentAccounts project={project} />;
}
