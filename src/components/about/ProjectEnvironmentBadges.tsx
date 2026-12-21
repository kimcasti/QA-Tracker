import { ExportOutlined, GlobalOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { ProjectEnvironment } from '../../types';
import { normalizeEnvironmentUrl } from '../../modules/projects/utils/environmentUrl';
import { environmentHost } from '../../modules/projects/utils/projectEnvironments';

type ProjectEnvironmentBadgesProps = {
  environments: ProjectEnvironment[];
  /** `compact` reduce altura, texto y relleno (cabecera de «Acerca de»). */
  size?: 'default' | 'compact';
  /** Rótulo opcional antepuesto a las etiquetas; solo se pinta si hay etiquetas. */
  label?: string;
  /** Icono de globo (decorativo) delante del rótulo. Solo tiene efecto con `label`. */
  showLabelIcon?: boolean;
  /** Icono de enlace externo (decorativo) al final del dominio de cada etiqueta. */
  showExternalIcon?: boolean;
};

/**
 * Etiquetas de dos partes (nombre | dominio) que abren cada entorno en una pestaña nueva.
 * Solo se pinta el enlace si la URL pasa la validación http/https.
 */
export function ProjectEnvironmentBadges({
  environments,
  size = 'default',
  label,
  showLabelIcon = false,
  showExternalIcon = false,
}: ProjectEnvironmentBadgesProps) {
  const { t } = useTranslation();
  const compact = size === 'compact';
  const items = environments.flatMap(environment => {
    const url = normalizeEnvironmentUrl(environment.url);
    const name = environment.name.trim();
    if (!url.ok || !url.value || !name) return [];
    return [{ name, href: url.value, host: environmentHost(url.value) }];
  });

  if (items.length === 0) return null;

  const list = (
    <ul aria-label={t('project.about.environments.list_label')} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {items.map(item => (
        <li key={`${item.name}-${item.href}`} className="flex min-w-0 max-w-full">
          <a
            href={item.href}
            title={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('project.about.environments.open_in_new_tab', { name: item.name })}
            className={`inline-flex min-w-0 max-w-full items-stretch overflow-hidden rounded-md border border-qa-border font-semibold no-underline shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qa-accent focus-visible:ring-offset-1 ${
              compact ? 'h-6 text-[11px]' : 'h-7 text-xs'
            }`}
          >
            <span
              className={`flex items-center whitespace-nowrap bg-qa-primary text-white ${
                compact ? 'px-2' : 'px-2.5'
              }`}
            >
              {item.name}
            </span>
            <span
              className={`flex min-w-0 items-center bg-qa-accent-soft text-qa-primary ${
                compact ? 'px-2' : 'px-2.5'
              }`}
            >
              <span className="max-w-[16rem] truncate whitespace-nowrap">{item.host}</span>
              {showExternalIcon ? (
                <ExportOutlined aria-hidden="true" className="ml-1.5 shrink-0 text-[10px]" />
              ) : null}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );

  if (!label) return list;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-qa-secondary">
        {showLabelIcon ? <GlobalOutlined aria-hidden="true" /> : null}
        {label}
      </span>
      {list}
    </div>
  );
}
