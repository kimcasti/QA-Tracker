import { App as AntdApp } from 'antd';
import { toApiError } from '../../../config/http';
import { tr } from '../../../i18n/format';
import type { Project } from '../../../types';
import { ARCHIVE_COPY, isProjectQuotaError } from '../utils/projectArchive';
import { useProjects } from './useProjects';

interface UseUnarchiveProjectOptions {
  /** El cliente ya sabe que el plan no tiene cupo libre. */
  quotaLooksFull?: boolean;
  /** Lleva a la persona al flujo de ampliar el plan (el mismo que al crear un proyecto). */
  onViewPlans: () => void;
  viewPlansLabel?: string;
}

/**
 * Recupera un proyecto archivado. Sin cupo en el plan explica por qué y ofrece ampliarlo;
 * cualquier otro fallo se muestra con el mensaje del servidor.
 */
export function useUnarchiveProject({
  quotaLooksFull = false,
  onViewPlans,
  viewPlansLabel,
}: UseUnarchiveProjectOptions) {
  const { message, modal } = AntdApp.useApp();
  const { unarchive, isUnarchiving } = useProjects();

  const showNoQuotaDialog = () =>
    modal.confirm({
      title: ARCHIVE_COPY.noQuotaTitle,
      content: ARCHIVE_COPY.noQuotaBody,
      okText: viewPlansLabel ?? ARCHIVE_COPY.viewPlans,
      cancelText: tr('admin.common.close'),
      onOk: onViewPlans,
    });

  const restore = async (project: Pick<Project, 'id' | 'name'>) => {
    // Siempre se pregunta a la API: el cupo lo decide ella, no la cuenta que ve el cliente.
    try {
      await unarchive(project.id);
      message.success(ARCHIVE_COPY.unarchivedSuccess);
      return true;
    } catch (error) {
      const apiError = toApiError(error);
      if (isProjectQuotaError(apiError, quotaLooksFull)) {
        showNoQuotaDialog();
      } else {
        message.error(apiError.message || tr('admin.projects.restoreFailed'));
      }
      return false;
    }
  };

  return { restore, isRestoring: isUnarchiving };
}
