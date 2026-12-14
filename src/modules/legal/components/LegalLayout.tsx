import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePublicDocumentTitle } from '../../public/hooks/usePublicDocumentTitle';
import { PUBLIC_CONTAINER, PublicShell } from '../../public/components/PublicShell';
import { publicLegalLinks } from '../../public/utils/publicSiteLinks';
import type { LegalDocument } from '../content';
import { legalHighlights } from '../content';

type LegalLayoutProps = {
  document: LegalDocument;
};

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent';

function sectionId(index: number) {
  return `seccion-${index + 1}`;
}

function BackToHome() {
  return (
    <Link
      to="/"
      className={`inline-flex min-h-11 items-center rounded-md text-base font-semibold text-qa-primary no-underline hover:underline ${focusRing}`}
    >
      Volver al inicio
    </Link>
  );
}

function DocumentTabs({ activePath }: { activePath: LegalDocument['path'] }) {
  return (
    <div className="border-b border-qa-border">
      <div className={PUBLIC_CONTAINER}>
        <nav aria-label="Documentos legales" className="-mb-px flex flex-wrap gap-x-6 sm:gap-x-8">
          {publicLegalLinks.map(item => {
            const isActive = item.href === activePath;
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex min-h-11 items-center rounded-sm text-base no-underline ${focusRing} ${
                  isActive
                    ? 'font-semibold text-qa-primary'
                    : 'font-medium text-qa-secondary hover:text-qa-primary'
                }`}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-qa-primary"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

function SectionIndex({ sections }: { sections: LegalDocument['sections'] }) {
  return (
    <nav aria-label="En esta página">
      <ol className="m-0 list-none space-y-1 p-0">
        {sections.map((section, index) => (
          <li key={section.title}>
            <a
              href={`#${sectionId(index)}`}
              className={`flex min-h-11 items-center gap-2 rounded-sm py-1 text-base leading-snug text-qa-secondary no-underline underline-offset-4 hover:text-qa-primary hover:underline focus-visible:text-qa-primary focus-visible:underline lg:min-h-0 ${focusRing}`}
            >
              <span className="w-6 shrink-0 text-qa-secondary tabular-nums">{index + 1}.</span>
              <span>{section.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default function LegalLayout({ document }: LegalLayoutProps) {
  usePublicDocumentTitle(`${document.title} | QA Tracker`);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    // Solo al cambiar de documento: un cambio de hash (índice lateral) no debe volver arriba.
  }, [document.path]);

  return (
    <PublicShell variant="minimal" headerAction={<BackToHome />}>
      <DocumentTabs activePath={document.path} />

      <div key={document.path} className={`${PUBLIC_CONTAINER} qa-view-enter py-10 sm:py-14`}>
        <header>
          <h1
            className="qa-display m-0 max-w-[44rem]"
            style={{ fontSize: 'clamp(2rem, 1.3rem + 3vw, 3.25rem)' }}
          >
            {document.title}
          </h1>
          <p className="m-0 mt-6 max-w-[44rem] text-[1.125rem] leading-relaxed text-qa-secondary">
            {document.description}
          </p>
          <p className="m-0 mt-4 max-w-[44rem] text-base leading-relaxed text-qa-secondary">
            {document.summary}
          </p>
          <aside
            aria-label="Resumen"
            className="mt-8 max-w-[44rem] border-l-2 border-qa-accent pl-5"
          >
            <p className="m-0 font-semibold text-qa-text">Resumen</p>
            <p className="m-0 mt-1 text-base leading-relaxed text-qa-secondary">{document.note}</p>
          </aside>
        </header>

        <dl className="m-0 mt-10 grid gap-8 border-y border-qa-border py-8 md:grid-cols-3 md:gap-10">
          {legalHighlights.map(item => (
            <div key={item.title}>
              <dt className="font-semibold text-qa-text">{item.title}</dt>
              <dd className="m-0 mt-2 text-base leading-relaxed text-qa-secondary">
                {item.description}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
          <div className="hidden lg:block">
            <div className="lg:sticky lg:top-24">
              <SectionIndex sections={document.sections} />
            </div>
          </div>

          <details className="mb-10 rounded-[10px] border border-qa-border lg:hidden">
            <summary
              className={`flex min-h-11 cursor-pointer items-center rounded-[10px] px-4 font-semibold text-qa-text ${focusRing}`}
            >
              En esta página
            </summary>
            <div className="border-t border-qa-border px-4 py-2">
              <SectionIndex sections={document.sections} />
            </div>
          </details>

          <article className="min-w-0 max-w-[68ch]">
            {document.sections.map((section, index) => {
              const id = sectionId(index);
              const headingId = `${id}-titulo`;
              return (
                <section
                  key={section.title}
                  id={id}
                  aria-labelledby={headingId}
                  className={`scroll-mt-24 ${index === 0 ? '' : 'mt-12 border-t border-qa-border pt-12'}`}
                >
                  <h2
                    id={headingId}
                    className="m-0 text-[1.375rem] font-semibold leading-snug text-qa-text"
                  >
                    <span className="mr-2 text-qa-secondary tabular-nums">{index + 1}.</span>
                    {section.title}
                  </h2>
                  {section.body.map(paragraph => (
                    <p
                      key={paragraph}
                      className="m-0 mt-4 text-[1.0625rem] leading-[1.7] text-qa-text"
                    >
                      {paragraph}
                    </p>
                  ))}
                </section>
              );
            })}
          </article>
        </div>
      </div>
    </PublicShell>
  );
}
