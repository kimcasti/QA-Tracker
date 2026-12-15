import type { ProjectEnvironment } from '../../types';
import { normalizeEnvironmentUrl } from '../../modules/projects/utils/environmentUrl';
import { environmentHost } from '../../modules/projects/utils/projectEnvironments';

type ProjectEnvironmentBadgesProps = {
  environments: ProjectEnvironment[];
};

/**
 * Etiquetas de dos partes (nombre | dominio) que abren cada entorno en una pestaña nueva.
 * Solo se pinta el enlace si la URL pasa la validación http/https.
 */
export function ProjectEnvironmentBadges({ environments }: ProjectEnvironmentBadgesProps) {
  const items = environments.flatMap(environment => {
    const url = normalizeEnvironmentUrl(environment.url);
    const name = environment.name.trim();
    if (!url.ok || !url.value || !name) return [];
    return [{ name, href: url.value, host: environmentHost(url.value) }];
  });

  if (items.length === 0) return null;

  return (
    <ul aria-label="Entornos del proyecto" className="m-0 flex list-none flex-wrap gap-2 p-0">
      {items.map(item => (
        <li key={`${item.name}-${item.href}`} className="flex min-w-0 max-w-full">
          <a
            href={item.href}
            title={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir el entorno ${item.name} en una pestaña nueva`}
            className="inline-flex h-7 min-w-0 max-w-full items-stretch overflow-hidden rounded-md border border-qa-border text-xs font-semibold no-underline shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qa-accent focus-visible:ring-offset-1"
          >
            <span className="flex items-center whitespace-nowrap bg-qa-primary px-2.5 text-white">
              {item.name}
            </span>
            <span className="flex min-w-0 items-center bg-qa-accent-soft px-2.5 text-qa-primary">
              <span className="max-w-[16rem] truncate whitespace-nowrap">{item.host}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
