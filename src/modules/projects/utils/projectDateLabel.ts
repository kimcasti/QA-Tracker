import dayjs from 'dayjs';
import type { Project } from '../../../types';
import { datePattern, tr } from '../../../i18n/format';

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
      label: tr('admin.projectDate.developmentStart', { date: developmentStart.format(datePattern('medium')) }),
      title: tr('admin.projectDate.developmentStartTitle'),
    };
  }
  const registeredAt = dayjs(project.createdAt || '');
  if (registeredAt.isValid()) {
    return {
      label: tr('admin.projectDate.registered', { date: registeredAt.format(datePattern('medium')) }),
      title: tr('admin.projectDate.registeredTitle'),
    };
  }
  return null;
}
