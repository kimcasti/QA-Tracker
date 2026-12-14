import { PUBLIC_CONTAINER } from '../PublicShell';
import { LottieFigure } from '../LottieFigure';
import { problemContent } from './landingContent';
import { SectionHeading } from './SectionHeading';

export function ProblemSection() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="problema-titulo"
      className="scroll-mt-20 bg-white py-12 sm:py-20 lg:py-24"
    >
      <div className={PUBLIC_CONTAINER}>
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16">
          <div>
            <SectionHeading id="problema-titulo">{problemContent.title}</SectionHeading>
            <p className="m-0 mt-6 max-w-[40rem] text-lg leading-relaxed text-qa-secondary">
              {problemContent.text}
            </p>
          </div>
          <LottieFigure
            load={() => import('../../assets/lottie/bug-hunt.json')}
            width={400}
            height={300}
            restFrame={100}
            className="mx-auto max-w-[240px] lg:mx-0 lg:max-w-[360px]"
          />
        </div>
        <dl className="m-0 mt-10 divide-y divide-qa-border border-y border-qa-border lg:mt-14 lg:grid lg:grid-cols-3 lg:gap-x-10 lg:divide-y-0 lg:border-y-0">
          {problemContent.benefits.map(item => (
            <div key={item.title} className="py-6 lg:border-t lg:border-qa-border">
              <dt className="text-lg font-semibold text-qa-text">{item.title}</dt>
              <dd className="m-0 mt-2 max-w-[40rem] text-base leading-relaxed text-qa-secondary">
                {item.text}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
