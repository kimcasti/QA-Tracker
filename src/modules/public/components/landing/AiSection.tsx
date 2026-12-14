import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { PUBLIC_CONTAINER } from '../PublicShell';
import { aiContent, heroThread } from './landingContent';
import { SectionHeading } from './SectionHeading';

type AiSectionProps = {
  onSignup: () => void;
};

const caseTitles = heroThread.nodes.filter(node => node.kind === 'Caso').map(node => node.text);

export function AiSection({ onSignup }: AiSectionProps) {
  return (
    <section
      id="ia"
      aria-labelledby="ia-titulo"
      className="scroll-mt-20 bg-white py-12 sm:py-20 lg:py-24"
    >
      <div className={`${PUBLIC_CONTAINER} grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-16`}>
        <div>
          <p className="m-0 mb-5 inline-block rounded-full border border-qa-border px-3 py-1 text-sm font-medium text-qa-text">
            {aiContent.badge}
          </p>
          <SectionHeading id="ia-titulo">{aiContent.title}</SectionHeading>
          <p className="m-0 mt-6 max-w-[40rem] text-lg leading-relaxed text-qa-secondary">
            {aiContent.text}
          </p>
          <ul className="m-0 mt-6 grid list-none gap-3 p-0">
            {aiContent.features.map(feature => (
              <li key={feature} className="flex items-start gap-3 text-base text-qa-text">
                <CheckOutlined aria-hidden="true" className="mt-1 text-qa-primary" />
                {feature}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <Button type="primary" size="large" onClick={onSignup}>
              {aiContent.cta}
            </Button>
          </div>
        </div>

        <figure className="m-0 rounded-2xl border border-qa-border bg-white p-5 sm:p-7">
          <div>
            <p className="m-0 text-sm text-qa-secondary">{aiContent.featureLabel}</p>
            <p className="m-0 mt-1 text-base font-medium leading-snug text-qa-text">
              {aiContent.story}
            </p>
          </div>
          <div className="mt-6 border-t border-qa-border pt-6">
            <p className="m-0 text-base font-semibold text-qa-text">{aiContent.generatedTitle}</p>
            <ul className="m-0 mt-3 grid list-none gap-2 p-0">
              {caseTitles.map(title => (
                <li key={title} className="flex items-start gap-3 text-base text-qa-text">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-qa-accent"
                  />
                  {title}
                </li>
              ))}
            </ul>
            <p className="m-0 mt-3 text-sm text-qa-secondary">{aiContent.moreCases}</p>
          </div>
          <div className="mt-6 border-t border-qa-border pt-6">
            <p className="m-0 text-base font-medium text-qa-text">{aiContent.coverageLabel}</p>
            <div
              role="img"
              aria-label={aiContent.coverageLabel}
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-qa-accent-soft"
            >
              <div
                className="h-full rounded-full bg-qa-accent"
                style={{ width: `${aiContent.coverageValue}%` }}
              />
            </div>
          </div>
          <figcaption className="mt-6 text-sm text-qa-secondary">{aiContent.figureCaption}</figcaption>
        </figure>
      </div>
    </section>
  );
}
