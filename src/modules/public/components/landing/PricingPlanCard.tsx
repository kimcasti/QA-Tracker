import { useState, type MouseEvent, type PointerEvent } from 'react';
import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { motion, useReducedMotion, useSpring } from 'motion/react';
import { PRICING_BUGS } from '../../bugHunt/bugHuntConfig';
import { HuntBug } from '../../bugHunt/HuntBug';
import { useBugHunt } from '../../bugHunt/useBugHunt';
import { GrowthUsdApprox } from '../../../plans/components/GrowthUsdApprox';
import { getPublicContactUrl } from '../../utils/publicSiteLinks';
import { OnDarkButton } from './OnDarkButton';
import { pricingBackContent, pricingContent, type PricingPlan } from './landingContent';

const MAX_TILT_DEG = 3;
const LIFT_PX = 6;
const PERSPECTIVE_PX = 900;
const SPRING = { stiffness: 300, damping: 30, mass: 1 } as const;
const FLIP_EASE = [0.2, 0, 0, 1] as const;
const FLIP_SECONDS = 0.55;

function PlanAction({ plan, onSignup }: { plan: PricingPlan; onSignup: () => void }) {
  if (plan.featured) {
    return (
      <OnDarkButton onClick={onSignup} className="!w-full">
        {plan.cta}
      </OnDarkButton>
    );
  }
  if (plan.id === 'enterprise') {
    return (
      <Button size="large" block href={getPublicContactUrl()} target="_blank" rel="noreferrer">
        {plan.cta}
      </Button>
    );
  }
  return (
    <Button size="large" block onClick={onSignup}>
      {plan.cta}
    </Button>
  );
}

export function PricingPlanCard({ plan, onSignup }: { plan: PricingPlan; onSignup: () => void }) {
  const reduceMotion = useReducedMotion();
  const { squashedIds } = useBugHunt();
  const [flipped, setFlipped] = useState(false);
  const rotateX = useSpring(0, SPRING);
  const rotateY = useSpring(0, SPRING);
  const lift = useSpring(0, SPRING);

  const featured = plan.featured === true;
  const bugs = PRICING_BUGS[plan.id];
  const allFixed = bugs.every(bug => squashedIds.has(bug.id));

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(px * 2 * MAX_TILT_DEG);
    rotateX.set(-py * 2 * MAX_TILT_DEG);
    lift.set(-LIFT_PX);
  };

  const resetTilt = () => {
    rotateX.set(0);
    rotateY.set(0);
    lift.set(0);
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    // El botón de acción, los enlaces y el botón «Volver al plan» se encargan de lo suyo.
    if ((event.target as HTMLElement).closest('a, button')) return;
    setFlipped(value => !value);
  };

  return (
    <div
      style={{ perspective: PERSPECTIVE_PX }}
      className="hover:cursor-pointer"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onClick={handleClick}
    >
      <motion.div
        className="h-full rounded-2xl transition-shadow duration-300 motion-safe:hover:shadow-[0_24px_48px_-28px_color-mix(in_srgb,var(--color-qa-primary)_45%,transparent)]"
        style={{ rotateX, rotateY, y: lift, transformStyle: 'preserve-3d' }}
      >
        <motion.div
          className="grid h-full [&>*]:col-start-1 [&>*]:row-start-1"
          style={{ transformStyle: 'preserve-3d' }}
          initial={false}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: reduceMotion ? 0 : FLIP_SECONDS, ease: FLIP_EASE }}
        >
          <article
            inert={flipped}
            aria-hidden={flipped || undefined}
            className={`flex flex-col rounded-2xl border p-6 [backface-visibility:hidden] sm:p-8 ${
              featured
                ? 'border-qa-primary bg-qa-primary text-white'
                : 'border-qa-border bg-white text-qa-text'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="m-0 text-xl font-semibold">{plan.name}</h3>
              {featured ? (
                <span className="rounded-full bg-qa-accent-soft px-3 py-1 text-sm font-medium text-qa-primary">
                  {pricingContent.recommendedLabel}
                </span>
              ) : null}
            </div>
            <p className="m-0 mt-5 flex flex-wrap items-baseline gap-x-2">
              <span className="qa-display text-[2.5rem]">{plan.price}</span>
              {plan.priceNote ? <span className="text-base text-white/80">{plan.priceNote}</span> : null}
            </p>
            {plan.id === 'growth' ? <GrowthUsdApprox reserveSpace className="mt-1 text-white/80" /> : null}
            <ul className="m-0 mt-6 grid list-none gap-3 p-0">
              {plan.features.map(feature => (
                <li key={feature} className="flex items-start gap-3 text-base">
                  <CheckOutlined
                    aria-hidden="true"
                    className={`mt-1 ${featured ? 'text-qa-accent' : 'text-qa-primary'}`}
                  />
                  <span className={featured ? 'text-white/90' : 'text-qa-secondary'}>{feature}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              <PlanAction plan={plan} onSignup={onSignup} />
            </div>
          </article>

          <div
            inert={!flipped}
            aria-hidden={!flipped}
            className={`relative flex flex-col rounded-2xl border bg-qa-primary-deep p-6 text-white [backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-8 ${
              featured ? 'border-qa-accent/40' : 'border-qa-primary-deep'
            }`}
          >
            <p className="m-0 text-sm text-white/70">{plan.name}</p>
            <p className="qa-display m-0 mt-3 text-[1.75rem]">
              {allFixed ? pricingBackContent.doneTitle : pricingBackContent.huntTitle(bugs.length)}
            </p>
            <p className="m-0 mt-2 text-base text-white/80">
              {allFixed ? pricingBackContent.doneDetail : pricingBackContent.huntDetail}
            </p>
            {bugs.map(bug => (
              <HuntBug
                key={bug.id}
                id={bug.id}
                kind={bug.kind}
                size={bug.size}
                rotate={bug.rotate}
                opacity={bug.opacity}
                tooltipPlacement="bottom"
                position={{ left: `${bug.left}%`, top: `${bug.top}%`, transform: 'translate(-50%, -50%)' }}
              />
            ))}
            <div className="mt-auto pt-8">
              <Button
                type="text"
                size="large"
                onClick={() => setFlipped(false)}
                className="!px-3 !text-white !underline !underline-offset-4 hover:!bg-white/10 hover:!text-white focus-visible:!outline-white"
              >
                {pricingBackContent.back}
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
