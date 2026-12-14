import { useRef } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { PUBLIC_CONTAINER } from '../PublicShell';
import { flowContent } from './landingContent';
import { SectionHeading } from './SectionHeading';

const STEP_STAGGER = 0.22;
const STEP_DURATION = 0.4;
const LINE_DURATION = 1.1;
const SEGMENT_DURATION = 0.2;

export function FlowSection() {
  const lastIndex = flowContent.steps.length - 1;
  const reduceMotion = useReducedMotion() ?? false;
  const listRef = useRef<HTMLOListElement>(null);
  const inView = useInView(listRef, { once: true, amount: 0.3 });
  const play = reduceMotion || inView;

  return (
    <section
      aria-labelledby="flujo-titulo"
      className="scroll-mt-20 bg-qa-bg py-12 sm:py-20 lg:py-24"
    >
      <div className={PUBLIC_CONTAINER}>
        <SectionHeading id="flujo-titulo">{flowContent.title}</SectionHeading>
        <ol
          ref={listRef}
          className="relative m-0 mt-8 grid sm:mt-12 list-none gap-0 p-0 lg:grid-cols-5 lg:gap-8"
        >
          <motion.span
            aria-hidden="true"
            className="absolute left-[5px] right-0 top-[4px] hidden h-0.5 origin-left bg-qa-accent lg:block"
            initial={reduceMotion ? false : { scaleX: 0 }}
            animate={{ scaleX: play ? 1 : 0 }}
            transition={{ duration: LINE_DURATION, ease: 'linear' }}
          />
          {flowContent.steps.map((step, index) => {
            const stepDelay = index * STEP_STAGGER;
            const stepTransition = { duration: STEP_DURATION, delay: stepDelay, ease: 'easeOut' } as const;
            return (
              <li
                key={step.title}
                className="relative pb-6 pl-8 last:pb-0 lg:pb-0 lg:pl-0 lg:pt-8"
              >
                {index < lastIndex ? (
                  <motion.span
                    aria-hidden="true"
                    className="absolute -bottom-[11px] left-[4px] top-[11px] w-0.5 origin-top bg-qa-accent lg:hidden"
                    initial={reduceMotion ? false : { scaleY: 0 }}
                    animate={{ scaleY: play ? 1 : 0 }}
                    transition={{
                      duration: SEGMENT_DURATION,
                      delay: stepDelay + STEP_DURATION,
                      ease: 'easeOut',
                    }}
                  />
                ) : null}
                <motion.span
                  aria-hidden="true"
                  className="absolute left-0 top-[6px] h-2.5 w-2.5 rounded-full bg-qa-accent lg:top-0"
                  initial={reduceMotion ? false : { scale: 0 }}
                  animate={{ scale: play ? 1 : 0 }}
                  transition={{ type: 'spring', duration: STEP_DURATION, bounce: 0.5, delay: stepDelay }}
                />
                <motion.div
                  className="flex items-baseline gap-3 lg:block"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={play ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
                  transition={stepTransition}
                >
                  <span className="qa-display text-2xl text-qa-primary lg:block">{index + 1}</span>
                  <h3 className="m-0 text-lg font-semibold text-qa-text lg:mt-1">{step.title}</h3>
                </motion.div>
                <motion.p
                  className="m-0 mt-2 text-base leading-relaxed text-qa-secondary"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={play ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
                  transition={stepTransition}
                >
                  {step.text}
                </motion.p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
