import {
  ApiOutlined,
  DownOutlined,
  FileTextOutlined,
  GlobalOutlined,
  LogoutOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Avatar, Dropdown, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAppLanguage } from '../i18n/LanguageProvider';
import { useNavigate } from 'react-router-dom';

const { Text } = Typography;

type UserMenuProps = {
  email: string;
  userDisplayName: string;
  userInitial: string;
  roleLabel?: string;
  globalRoleLabel?: string;
  onLogout: () => void;
  onOpenNotes: () => void;
  notesActive?: boolean;
  isViewer?: boolean;
  /** Developer o Designer: sin Jira, automatización ni notas (su API responde 403). */
  isCollaborator?: boolean;
};

export function UserMenu({
  email,
  userDisplayName,
  userInitial,
  roleLabel,
  globalRoleLabel,
  onLogout,
  onOpenNotes,
  notesActive = false,
  isViewer = false,
  isCollaborator = false,
}: UserMenuProps) {
  const { t } = useTranslation();
  const { language, setLanguage } = useAppLanguage();
  const navigate = useNavigate();

  const workspaceTools: MenuProps['items'] = [
    {
      key: 'integrations',
      icon: <ApiOutlined />,
      label: t('user_menu.integrations'),
      onClick: () => navigate('/settings/integrations'),
    },
    {
      key: 'automation',
      icon: <ThunderboltOutlined />,
      label: t('user_menu.automation'),
      onClick: () => navigate('/automation/connect'),
    },
    {
      key: 'notes',
      icon: <FileTextOutlined />,
      label: t('user_menu.notes'),
      disabled: notesActive,
      onClick: onOpenNotes,
    },
    {
      type: 'divider',
    },
  ];

  const items: MenuProps['items'] = [
    ...(isCollaborator ? [] : workspaceTools),
    {
      key: 'language',
      icon: <GlobalOutlined />,
      label: t('user_menu.change_language'),
      children: [
        {
          key: 'lang-es',
          label: t('language.es'),
          onClick: () => setLanguage('es'),
        },
        {
          key: 'lang-en',
          label: t('language.en'),
          onClick: () => setLanguage('en'),
        },
      ],
    },
    {
      type: 'divider',
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: t('user_menu.logout'),
      danger: true,
      onClick: onLogout,
    },
  ];

  return (
    <Dropdown menu={{ items, selectable: false }} trigger={['click']} placement="bottomRight">
      <button
        type="button"
        aria-label={t('user_menu.aria', { name: userDisplayName })}
        className="flex min-h-[44px] max-w-full items-center gap-2 rounded-2xl border border-slate-100 bg-white/80 px-2 py-1.5 text-left transition hover:border-slate-200 hover:bg-white md:w-[280px] md:gap-3 md:px-4 xl:w-[340px]"
      >
        <Avatar size={36} className="shrink-0 !bg-qa-primary">
          {userInitial}
        </Avatar>
        <div className="hidden min-w-0 flex-1 flex-col leading-tight md:flex">
          <div className="flex min-w-0 items-center gap-2">
            <Text strong className="truncate text-[13px]">
              {userDisplayName}
            </Text>
            {globalRoleLabel ? (
              <span className="shrink-0 rounded-full bg-qa-primary px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                {globalRoleLabel}
              </span>
            ) : null}
            {roleLabel ? (
              <span className="shrink-0 rounded-full bg-qa-accent-soft px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-qa-primary">
                {roleLabel}
              </span>
            ) : null}
          </div>
          <Text type="secondary" className="mt-0.5 truncate text-[11px]">
            {email}
          </Text>
        </div>
        <Space size={4} className="shrink-0 text-xs text-slate-400 md:ml-auto">
          <span className="hidden rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase md:block">
            {language}
          </span>
          <DownOutlined />
        </Space>
      </button>
    </Dropdown>
  );
}
