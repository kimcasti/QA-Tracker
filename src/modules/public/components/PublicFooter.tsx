import { Link } from 'react-router-dom';
import { qaBrand } from '../../../theme/palette';
import { getPublicContactUrl, publicLegalLinks } from '../utils/publicSiteLinks';
import { BrandMark } from './BrandMark';

const linkClass =
  'inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-qa-text no-underline underline-offset-4 hover:text-qa-primary hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent';

export function PublicFooter() {
  return (
    <footer className="border-t border-qa-border bg-white">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <BrandMark size={28} className="mt-0.5" />
          <div>
            <p className="m-0 text-base font-semibold text-qa-text">{qaBrand.name}</p>
            <p className="m-0 mt-1 max-w-[28rem] text-sm text-qa-secondary">
              Operación QA con trazabilidad, reportes técnicos e IA asistencial.
            </p>
          </div>
        </div>

        <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-1">
          {publicLegalLinks.map(link => (
            <Link key={link.href} to={link.href} className={linkClass}>
              {link.label}
            </Link>
          ))}
          <a href={getPublicContactUrl()} target="_blank" rel="noreferrer" className={linkClass}>
            Contacto
          </a>
        </nav>
      </div>
    </footer>
  );
}
