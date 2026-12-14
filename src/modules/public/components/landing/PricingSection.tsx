import { PUBLIC_CONTAINER } from '../PublicShell';
import { PricingPlanCard } from './PricingPlanCard';
import { pricingContent } from './landingContent';
import { SectionHeading } from './SectionHeading';

type PricingSectionProps = {
  onSignup: () => void;
};

export function PricingSection({ onSignup }: PricingSectionProps) {
  const { upgrade } = pricingContent;

  return (
    <section
      id="precios"
      aria-labelledby="precios-titulo"
      className="scroll-mt-20 overflow-x-clip bg-qa-bg py-12 sm:py-20 lg:py-24"
    >
      <div className={PUBLIC_CONTAINER}>
        <SectionHeading id="precios-titulo">{pricingContent.title}</SectionHeading>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {pricingContent.plans.map(plan => (
            <PricingPlanCard key={plan.id} plan={plan} onSignup={onSignup} />
          ))}
        </div>

        <div className="mt-16 border-t border-qa-border pt-12">
          <h3 className="m-0 max-w-[40rem] text-2xl font-semibold text-qa-text">{upgrade.title}</h3>
          <p className="m-0 mt-3 max-w-[40rem] text-base text-qa-secondary">{upgrade.text}</p>
          <ol className="m-0 mt-6 grid list-none gap-6 p-0 sm:mt-8 lg:grid-cols-4 lg:gap-8">
            {upgrade.steps.map((step, index) => (
              <li key={step.title}>
                <div className="flex items-baseline gap-3 lg:block">
                  <span className="qa-display text-2xl text-qa-primary lg:block">{index + 1}</span>
                  <h4 className="m-0 text-base font-semibold text-qa-text lg:mt-1">{step.title}</h4>
                </div>
                <p className="m-0 mt-2 text-base leading-relaxed text-qa-secondary">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
