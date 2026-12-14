import { Button } from 'antd';
import { NavyBackdropDecor, PUBLIC_NAVY_SURFACE } from '../NavyBackdrop';
import { PUBLIC_CONTAINER } from '../PublicShell';
import { LottieFigure } from '../LottieFigure';
import { closingContent } from './landingContent';
import { OnDarkButton } from './OnDarkButton';
import { SectionHeading } from './SectionHeading';

type ClosingCtaProps = {
  onSignup: () => void;
  onLogin: () => void;
};

export function ClosingCta({ onSignup, onLogin }: ClosingCtaProps) {
  return (
    <section
      aria-labelledby="cierre-titulo"
      className={`${PUBLIC_NAVY_SURFACE} py-16 sm:py-20 lg:py-24`}
    >
      <NavyBackdropDecor variant="cierre" />
      <div
        className={`${PUBLIC_CONTAINER} pointer-events-none *:pointer-events-auto md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:items-center md:gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:gap-16`}
      >
        <div>
          <SectionHeading id="cierre-titulo" className="max-w-[40rem] text-white">
            {closingContent.title}
          </SectionHeading>
          <p className="m-0 mt-5 max-w-[40rem] text-lg leading-relaxed text-white/80">
            {closingContent.text}
          </p>
          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-5">
            <OnDarkButton onClick={onSignup} className="!w-full sm:!w-auto">
              {closingContent.primary}
            </OnDarkButton>
            <Button
              type="text"
              size="large"
              onClick={onLogin}
              className="!px-3 !text-white !underline !underline-offset-4 hover:!bg-white/10 hover:!text-white focus-visible:!outline-white"
            >
              {closingContent.secondary}
            </Button>
          </div>
        </div>
        <LottieFigure
          load={() => import('../../assets/lottie/code-fix.json')}
          width={400}
          height={300}
          restFrame={130}
          className="mx-auto mt-10 max-w-[260px] md:mt-0 md:max-w-[380px]"
        />
      </div>
    </section>
  );
}
