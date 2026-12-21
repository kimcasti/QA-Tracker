import { CheckCircleOutlined, CopyOutlined, LinkOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

const guides = {
  unassigned: {
    label: 'workspace.automation.guide.unassigned.label',
    Icon: LinkOutlined,
    title: 'workspace.automation.guide.unassigned.title',
    description: 'workspace.automation.guide.unassigned.description',
    action: 'workspace.automation.guide.unassigned.action',
  },
  registered: {
    label: 'workspace.automation.guide.registered.label',
    Icon: CheckCircleOutlined,
    title: 'workspace.automation.guide.registered.title',
    description: 'workspace.automation.guide.registered.description',
    action: 'workspace.automation.guide.registered.action',
  },
  missing: {
    label: 'workspace.automation.guide.missing.label',
    Icon: SearchOutlined,
    title: 'workspace.automation.guide.missing.title',
    description: 'workspace.automation.guide.missing.description',
    action: 'workspace.automation.guide.missing.action',
  },
  duplicates: {
    label: 'workspace.automation.guide.duplicates.label',
    Icon: CopyOutlined,
    title: 'workspace.automation.guide.duplicates.title',
    description: 'workspace.automation.guide.duplicates.description',
    action: 'workspace.automation.guide.duplicates.action',
  },
} as const;

export default function CatalogTabGuide({ tab }: { tab: keyof typeof guides }) {
  const { t } = useTranslation();
  const guide = guides[tab];
  const Icon = guide.Icon;
  return (
    <aside role="note" aria-label={t('workspace.automation.guide.aria', { label: t(guide.label) })} className={`catalog-tab-guide is-${tab}`}>
      <span className="catalog-tab-guide-icon"><Icon aria-hidden="true" /></span>
      <div>
        <strong>{t(guide.title)}</strong>
        <p>{t(guide.description)}</p>
        <div className="catalog-tab-guide-action"><span>{t('workspace.automation.guide.what_to_do')}</span>{t(guide.action)}</div>
      </div>
    </aside>
  );
}
