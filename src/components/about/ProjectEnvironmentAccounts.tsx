import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { CopyOutlined, EyeInvisibleOutlined, EyeOutlined, KeyOutlined } from '@ant-design/icons';
import { useEnvironmentAccounts } from '../../modules/projects/hooks/useEnvironmentAccounts';
import {
  revealEnvironmentAccountPassword,
  serverErrorMessage,
} from '../../modules/projects/services/environmentAccountsService';
import { useWorkspaceAccess } from '../../modules/workspace/hooks/useWorkspaceAccess';
import type {
  Project,
  ProjectEnvironment,
  ProjectEnvironmentAccount,
} from '../../types';
import { ProjectEnvironmentBadges } from './ProjectEnvironmentBadges';

/** Segundos que una contraseña revelada permanece a la vista. */
export const REVEAL_VISIBLE_MS = 30_000;

const ACTION_BUTTON = '!h-11 !min-w-11 sm:!h-8 sm:!min-w-8';

type Props = {
  project: Pick<Project, 'documentId' | 'environments'>;
};

type AccountRowProps = {
  projectDocumentId: string;
  environmentName: string;
  account: ProjectEnvironmentAccount;
  canReveal: boolean;
};

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function AccountRow({ projectDocumentId, environmentName, account, canReveal }: AccountRowProps) {
  const { t } = useTranslation();
  // La contraseña en claro vive SOLO aquí (estado local). Nunca en la caché de React Query,
  // ni en storage, ni en logs. Se borra al ocultar, a los 30 s y al desmontar.
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState<'show' | 'copy' | null>(null);
  const timerRef = useRef<number | null>(null);
  // Se incrementa para invalidar peticiones en vuelo (ocultar, desmontar).
  const epochRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    epochRef.current += 1;
    clearTimer();
    setRevealed(null);
    setBusy(null);
  }, [clearTimer]);

  useEffect(
    () => () => {
      epochRef.current += 1;
      clearTimer();
    },
    [clearTimer],
  );

  const label = t('project.about.accounts.role_in_environment', { role: account.role, environment: environmentName });

  const handleShow = async () => {
    const epoch = ++epochRef.current;
    setBusy('show');
    try {
      const password = await revealEnvironmentAccountPassword(projectDocumentId, account.documentId);
      if (epoch !== epochRef.current) return;
      setRevealed(password);
      clearTimer();
      timerRef.current = window.setTimeout(hide, REVEAL_VISIBLE_MS);
    } catch (error) {
      if (epoch !== epochRef.current) return;
      message.error(serverErrorMessage(error) || t('project.about.accounts.reveal_failed'));
    } finally {
      if (epoch === epochRef.current) setBusy(null);
    }
  };

  const handleCopyPassword = async () => {
    if (revealed !== null) {
      if (await copyToClipboard(revealed)) {
        message.success(t('project.about.accounts.password_copied'));
      } else {
        message.error(t('project.about.accounts.password_copy_failed'));
      }
      return;
    }

    const epoch = epochRef.current;
    setBusy('copy');
    try {
      // El valor se copia y se descarta: no se guarda en el estado.
      const password = await revealEnvironmentAccountPassword(projectDocumentId, account.documentId);
      if (epoch !== epochRef.current) return;
      if (await copyToClipboard(password)) {
        message.success(t('project.about.accounts.password_copied'));
      } else {
        message.error(t('project.about.accounts.password_copy_failed'));
      }
    } catch (error) {
      if (epoch !== epochRef.current) return;
      message.error(serverErrorMessage(error) || t('project.about.accounts.reveal_failed'));
    } finally {
      if (epoch === epochRef.current) setBusy(null);
    }
  };

  const handleCopyUsername = async () => {
    if (await copyToClipboard(account.username)) {
      message.success(t('project.about.accounts.username_copied'));
    } else {
      message.error(t('project.about.accounts.username_copy_failed'));
    }
  };

  return (
    <li className="grid min-w-0 grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0 @xl:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_minmax(0,1fr)] @xl:items-center @xl:gap-4">
      <div className="min-w-0">
        <span className="block text-xs text-qa-secondary @xl:sr-only">{t('project.about.accounts.role')}</span>
        <span className="block break-words text-sm font-semibold text-qa-text">{account.role}</span>
      </div>

      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <span className="block text-xs text-qa-secondary @xl:sr-only">{t('project.about.accounts.username')}</span>
          <span className="block select-text break-all text-sm text-qa-text">{account.username}</span>
        </div>
        <Button
          icon={<CopyOutlined />}
          onClick={() => void handleCopyUsername()}
          aria-label={t('project.about.accounts.copy_username_aria', { label })}
          title={t('project.about.accounts.copy_username')}
          className={`shrink-0 ${ACTION_BUTTON}`}
        />
      </div>

      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <span className="block text-xs text-qa-secondary @xl:sr-only">{t('project.about.accounts.password')}</span>
          {!account.hasPassword ? (
            <span className="block text-sm text-qa-secondary">{t('project.about.accounts.no_password')}</span>
          ) : revealed !== null ? (
            <span className="block select-text break-all font-mono text-sm text-qa-text">
              {revealed}
            </span>
          ) : (
            <span className="block text-sm text-qa-text">
              <span aria-hidden="true">••••••••</span>
              <span className="sr-only">{t('project.about.accounts.password_hidden')}</span>
            </span>
          )}
        </div>
        {account.hasPassword && canReveal ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              icon={revealed !== null ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              loading={busy === 'show'}
              disabled={busy === 'copy'}
              onClick={() => (revealed !== null ? hide() : void handleShow())}
              aria-label={revealed !== null ? t('project.about.accounts.hide_password_aria', { label }) : t('project.about.accounts.show_password_aria', { label })}
              className={ACTION_BUTTON}
            >
              <span className="hidden sm:inline">{revealed !== null ? t('project.about.accounts.hide') : t('project.about.accounts.show')}</span>
            </Button>
            <Button
              icon={<CopyOutlined />}
              loading={busy === 'copy'}
              disabled={busy === 'show'}
              onClick={() => void handleCopyPassword()}
              aria-label={t('project.about.accounts.copy_password_aria', { label })}
              className={ACTION_BUTTON}
            >
              <span className="hidden sm:inline">{t('project.about.accounts.copy')}</span>
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function EnvironmentGroup({
  projectDocumentId,
  environment,
  accounts,
  canReveal,
}: {
  projectDocumentId: string;
  environment: ProjectEnvironment;
  accounts: ProjectEnvironmentAccount[];
  canReveal: boolean;
}) {
  return (
    <div className="min-w-0">
      <ProjectEnvironmentBadges environments={[environment]} />
      <ul className="m-0 mt-3 list-none divide-y divide-qa-border p-0">
        {accounts.map(account => (
          <AccountRow
            key={account.documentId}
            projectDocumentId={projectDocumentId}
            environmentName={environment.name}
            account={account}
            canReveal={canReveal}
          />
        ))}
      </ul>
    </div>
  );
}

function AccountsCard({
  projectDocumentId,
  environments,
}: {
  projectDocumentId: string;
  environments: ProjectEnvironment[];
}) {
  const { t } = useTranslation();
  const { canRevealEnvironmentAccounts } = useWorkspaceAccess();
  const { data: accounts } = useEnvironmentAccounts(projectDocumentId, true);

  const groups = environments
    .map(environment => ({
      environment,
      accounts: (accounts ?? []).filter(account => account.environmentId === environment.id),
    }))
    .filter(group => group.accounts.length > 0);

  // Sin cuentas (o cargando, o con error) no aparece nada.
  if (groups.length === 0) return null;

  return (
    <section aria-labelledby="project-environment-accounts-title" className="@container">
      <Card
        variant="borderless"
        className="rounded-[28px] qa-surface-card qa-flat-surface"
        styles={{ body: { padding: 24 } }}
      >
        <div className="mb-5 flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-qa-border bg-qa-accent-soft text-qa-primary shadow-sm"
          >
            <KeyOutlined className="text-2xl" />
          </div>
          <div className="min-w-0">
            <h3
              id="project-environment-accounts-title"
              className="m-0 text-lg font-semibold text-qa-text"
            >
              {t('project.about.accounts.title')}
            </h3>
            <p className="m-0 text-sm text-qa-secondary">
              {t('project.about.accounts.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {groups.map(group => (
            <EnvironmentGroup
              key={group.environment.id}
              projectDocumentId={projectDocumentId}
              environment={group.environment}
              accounts={group.accounts}
              canReveal={canRevealEnvironmentAccounts}
            />
          ))}
        </div>
      </Card>
    </section>
  );
}

/**
 * Tarjeta «Cuentas de prueba» de la vista «Acerca de». Solo se pinta si el proyecto tiene entornos
 * y al menos una cuenta. Se remonta al cambiar de proyecto para borrar cualquier contraseña revelada.
 */
export function ProjectEnvironmentAccounts({ project }: Props) {
  const environments = project.environments ?? [];
  if (!project.documentId || environments.length === 0) return null;

  return (
    <AccountsCard
      key={project.documentId}
      projectDocumentId={project.documentId}
      environments={environments}
    />
  );
}
