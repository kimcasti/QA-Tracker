import React from 'react';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { qaPalette, softSurface } from '../../theme/palette';
import { getInitials } from './projectAccessText';

// Rotación determinista solo con tonos de marca.
const avatarTints = [
  qaPalette.functionalityStatus.completed,
  qaPalette.accent,
  qaPalette.primary,
  qaPalette.secondary,
  qaPalette.functionalityStatus.inProgress,
];

export function ProjectAccessMemberList({ members }: { members: Array<{ documentId?: string; name?: string | null }> }) {
  const { t } = useTranslation();
  if (!members.length) {
    return <Typography.Text className="text-qa-secondary">{t('project.about.access.no_members')}</Typography.Text>;
  }
  return (
    <div className="@container">
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 @md:grid-cols-2">
        {members.map((member, index) => (
          <li key={member.documentId || index} className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full font-semibold"
              style={{ backgroundColor: softSurface(avatarTints[index % avatarTints.length]), color: qaPalette.primary }}>
              {getInitials(member.name)}
            </span>
            <span className="min-w-0 break-words font-medium text-qa-text">{member.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
