import { BugitoFigure } from '../../../../components/bugito/BugitoFigure';
import { useMediaQuery } from '../../../../hooks/useMediaQuery';
import { PUBLIC_CONTAINER } from '../PublicShell';
import { testimonialsContent } from './landingContent';
import { SectionHeading } from './SectionHeading';

type Testimonial = {
  quote: string;
  author: string;
  role: string;
};

function Quote({ item, large = false }: { item: Testimonial; large?: boolean }) {
  return (
    <figure className="m-0 border-l-2 border-qa-accent py-1 pl-5">
      <blockquote
        className={`m-0 text-qa-text ${
          large ? 'text-[1.375rem] leading-[1.45]' : 'text-base leading-relaxed'
        }`}
      >
        {item.quote}
      </blockquote>
      <figcaption className="mt-4 text-base">
        <span className="font-semibold text-qa-text">{item.author}</span>
        <span className="text-qa-secondary">
          {' · '}
          {item.role}
        </span>
      </figcaption>
    </figure>
  );
}

export function TestimonialsSection() {
  const featured = testimonialsContent.items.find(item => 'featured' in item);
  const others = testimonialsContent.items.filter(item => item !== featured);
  // Una sola figura (y una sola animación) con el tamaño del breakpoint actual.
  const isMd = useMediaQuery('(min-width: 768px)');

  return (
    <section
      id="clientes"
      aria-labelledby="clientes-titulo"
      className="flow-root scroll-mt-20 bg-white pb-0 pt-12 sm:pt-20 lg:pt-24"
    >
      <div className={PUBLIC_CONTAINER}>
        <SectionHeading id="clientes-titulo">{testimonialsContent.title}</SectionHeading>
        <p className="m-0 mt-4 text-lg text-qa-secondary">{testimonialsContent.text}</p>

        <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-16">
          {featured ? (
            <div className="lg:col-span-7">
              <Quote item={featured} large />
            </div>
          ) : null}
          <div className="grid gap-8 lg:col-span-5">
            {others.map((item, index) => (
              <div key={item.author} className={index > 0 ? 'border-t border-qa-border pt-8' : ''}>
                <Quote item={item} />
              </div>
            ))}
          </div>
        </div>

        {/* Decorativo: Bugito acecha sobre la costura con la franja marina. El -mb compensa
            el margen transparente del .webp (~6 px a 320 px de alto) para que los pies toquen. */}
        <div className="mt-10 sm:mt-14 md:mr-[340px] lg:mr-[444px]">
          <div className="-mb-[2px] md:-mb-[3px]">
            <BugitoFigure pose="ninja" size={isMd ? 150 : 112} className="!ml-auto !mr-0" />
          </div>
        </div>
      </div>
    </section>
  );
}
