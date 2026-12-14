import { CheckOutlined } from '@ant-design/icons';
import { LottieFigure } from '../../../public/components/LottieFigure';

type AuthAsideProps = {
  title: string;
  description: string;
  points: readonly string[];
};

export function AuthAside({ title, description, points }: AuthAsideProps) {
  return (
    <aside className="hidden text-white lg:sticky lg:top-24 lg:order-first lg:block">
      <h2
        className="qa-display m-0 text-white"
        style={{ fontSize: 'clamp(2rem, 1.3rem + 2.2vw, 3.25rem)' }}
      >
        {title}
      </h2>
      <p className="m-0 mt-5 max-w-[34rem] text-lg leading-relaxed text-white/80">{description}</p>
      <ul className="m-0 mt-8 grid list-none gap-3 p-0">
        {points.map(point => (
          <li key={point} className="flex items-start gap-3 text-base text-white">
            <CheckOutlined aria-hidden="true" className="mt-1 text-qa-accent" />
            {point}
          </li>
        ))}
      </ul>
      <div className="mt-10 border-t border-white/15 pt-8">
        <LottieFigure
          load={() => import('../../../public/assets/lottie/test-checklist.json')}
          width={400}
          height={300}
          restFrame={130}
          className="max-w-[300px]"
        />
      </div>
    </aside>
  );
}
