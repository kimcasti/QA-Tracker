import { Button, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../bugito/BugitoFigure';
import type { BugitoPose } from '../bugito/poses';

export type AccessRestrictedReason = 'inactive_organization' | 'inactive_membership';

interface AccessRestrictedScreenProps {
  reason: AccessRestrictedReason;
  onBackToLogin: () => void;
}

const COPY: Record<AccessRestrictedReason, { pose: BugitoPose; titleKey: string; textKey: string }> = {
  inactive_organization: {
    pose: 'dormido',
    titleKey: 'workspace.system.org_paused_title',
    textKey: 'workspace.system.org_paused_text',
  },
  inactive_membership: {
    pose: 'pensando',
    titleKey: 'workspace.system.membership_off_title',
    textKey: 'workspace.system.membership_off_text',
  },
};

export function AccessRestrictedScreen({ reason, onBackToLogin }: AccessRestrictedScreenProps) {
  const { t } = useTranslation();
  const copy = COPY[reason];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose={copy.pose} size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          {t(copy.titleKey)}
        </Typography.Title>
        <p className="m-0 text-qa-secondary">{t(copy.textKey)}</p>
        <Button type="primary" size="large" className="mt-3 min-h-11" onClick={onBackToLogin}>
          {t('workspace.system.back_to_login')}
        </Button>
      </div>
    </main>
  );
}
