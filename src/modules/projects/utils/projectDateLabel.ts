import dayjs from 'dayjs';
import type { Project } from '../../../types';

export interface ProjectDateLabel {
  label: string;
  title: string;
}

export function projectDateLabel(
  project: Pick<Project, 'applicationCreatedAt' | 'createdAt'>,
): ProjectDateLabel | null {
  const developmentStart = dayjs(project.applicationCreatedAt || '');
  if (developmentStart.isValid()) {
    return {
      label: `Inicio de desarrollo ${developmentStart.format('DD MMM YYYY')}`,
      title: 'Fecha en que empezó el desarrollo de la aplicación',
    };
  }
  const registeredAt = dayjs(project.createdAt || '');
  if (registeredAt.isValid()) {
    return {
      label: `Registrado ${registeredAt.format('DD MMM YYYY')}`,
      title:
        'Fecha de registro en QA Tracker. Indica el inicio de desarrollo al editar el proyecto.',
    };
  }
  return null;
}
