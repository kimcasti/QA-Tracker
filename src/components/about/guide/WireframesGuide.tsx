import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, ConfigProvider, Tour, type TourProps } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../../bugito/BugitoFigure';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import type { IaSectionKey } from '../iaSections';
import {
  GUIDE_SECTIONS_TO_EXPAND,
  buildWireframesGuideSteps,
  filterGuideSteps,
  guideStepCounter,
  type WireframesGuideStep,
} from './wireframesGuideSteps';
import { hasSeenWireframesGuide, markWireframesGuideSeen } from './wireframesGuideStorage';

interface WireframesGuideProps {
  canUseAi: boolean;
  /** Despliega las secciones en memoria, sin guardar el cambio. */
  onExpandSections: (keys: readonly IaSectionKey[]) => void;
  /** Deja las secciones como las tenía guardadas la persona. */
  onReleaseSections: () => void;
}

/** Anclados a un botón: más grandes que el Tour por defecto sin tapar el objetivo. */
const ANCHORED_WIDTH = 'min(600px, calc(100vw - 32px))';
/** Centrados (bienvenida y cierre): mismo ancho que la guía del calendario. */
const CENTERED_WIDTH = 'min(720px, calc(100vw - 32px))';

const TOUR_STYLES: NonNullable<TourProps['styles']> = {
  header: { padding: '20px 24px 8px' },
  description: { padding: '0 24px' },
  footer: { padding: '16px 24px 20px', marginTop: 12, flexWrap: 'wrap', alignItems: 'center', gap: 12 },
};
const TOUR_CLASS_NAMES: NonNullable<TourProps['classNames']> = {
  footer: 'border-t border-qa-border',
};

const targetSelector = (target: string) => `[data-tour="${target}"]`;

function findTarget(target: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const element = document.querySelector<HTMLElement>(targetSelector(target));
  // Un elemento dentro de una sección plegada existe en el DOM pero no se ve.
  return element && element.getClientRects().length > 0 ? element : null;
}

/** Resuelve cuando ya se pintó el siguiente fotograma (dos rAF: el primero llega antes del pintado). */
function nextPaint(): Promise<void> {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'undefined') {
      resolve();
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

const TARGETS_WAIT_MS = 1500;
const TARGETS_POLL_MS = 50;

/** Espera a que los objetivos (que pueden venir de trozos diferidos) estén visibles; con tope. */
async function waitForTargets(targets: string[], isActive: () => boolean): Promise<void> {
  const deadline = Date.now() + TARGETS_WAIT_MS;
  while (isActive() && Date.now() < deadline && !targets.every(target => findTarget(target) !== null)) {
    await new Promise<void>(resolve => setTimeout(resolve, TARGETS_POLL_MS));
  }
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function StepBody({ step, isSmUp }: { step: WireframesGuideStep; isSmUp: boolean }) {
  const anchored = step.target !== null;
  const size = anchored ? (isSmUp ? 120 : 88) : isSmUp ? 200 : 110;
  return (
    <div
      className={`flex min-w-0 ${
        anchored ? 'items-start gap-4' : 'flex-col items-center gap-3 sm:flex-row sm:gap-6'
      }`}
    >
      <span className={`shrink-0 ${anchored ? '' : 'sm:w-40'}`}>
        <BugitoFigure pose="disenador" size={size} animated={step.animated} />
      </span>
      <p className="m-0 min-w-0 flex-1 text-base text-qa-text">{step.description}</p>
    </div>
  );
}

function StepTitle({ step }: { step: WireframesGuideStep }) {
  return (
    <span
      className={`font-bold text-qa-text ${step.target ? 'text-lg' : 'text-xl sm:text-2xl'}`}
    >
      {step.title}
    </span>
  );
}

export function WireframesGuide({ canUseAi, onExpandSections, onReleaseSections }: WireframesGuideProps) {
  const { t } = useTranslation();
  const [seen, setSeen] = useState(hasSeenWireframesGuide);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [current, setCurrent] = useState(0);
  const [steps, setSteps] = useState<WireframesGuideStep[]>([]);
  const isSmUp = useMediaQuery('(min-width: 640px)');
  const mounted = useRef(true);
  const openRef = useRef(false);
  const callbacks = useRef({ onExpandSections, onReleaseSections });
  callbacks.current = { onExpandSections, onReleaseSections };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (openRef.current) callbacks.current.onReleaseSections();
    };
  }, []);

  const markSeen = useCallback(() => {
    markWireframesGuideSeen();
    setSeen(true);
  }, []);

  const start = useCallback(async () => {
    if (openRef.current) return;
    openRef.current = true;
    setPreparing(true);
    markSeen();
    callbacks.current.onExpandSections(GUIDE_SECTIONS_TO_EXPAND);
    await nextPaint();
    if (!mounted.current) return;
    if (!openRef.current) {
      setPreparing(false);
      return;
    }
    const allSteps = buildWireframesGuideSteps({ canUseAi });
    await waitForTargets(
      allSteps.flatMap(step => (step.target ? [step.target] : [])),
      () => mounted.current && openRef.current,
    );
    if (!mounted.current) return;
    if (!openRef.current) {
      setPreparing(false);
      return;
    }
    setSteps(filterGuideSteps(allSteps, target => findTarget(target) !== null));
    setCurrent(0);
    setOpen(true);
    setPreparing(false);
  }, [canUseAi, markSeen]);

  const close = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    markSeen();
    setOpen(false);
    callbacks.current.onReleaseSections();
  }, [markSeen]);

  const tourSteps = useMemo<NonNullable<TourProps['steps']>>(
    () =>
      steps.map((step, index) => ({
        title: <StepTitle step={step} />,
        style: { width: step.target ? ANCHORED_WIDTH : CENTERED_WIDTH },
        description: <StepBody step={step} isSmUp={isSmUp} />,
        target: step.target ? () => findTarget(step.target as string) : null,
        prevButtonProps: { children: t('project.about.guide.previous'), className: '!h-11' },
        nextButtonProps: { children: index === steps.length - 1 ? t('project.about.guide.finish') : t('project.about.guide.next'), className: '!h-11' },
      })),
    [steps, isSmUp, t],
  );

  return (
    <>
      {seen ? (
        <div className="flex justify-end">
          <Button
            className="!min-h-11"
            icon={<QuestionCircleOutlined />}
            disabled={open}
            loading={preparing}
            onClick={() => void start()}
          >
            {t('project.about.guide.step_by_step')}
          </Button>
        </div>
      ) : (
        <section
          aria-label={t('project.about.guide.invitation_label')}
          className="flex flex-col items-center gap-4 rounded-2xl border border-qa-border bg-qa-accent-soft px-4 py-3 sm:flex-row"
        >
          <span className="shrink-0">
            <BugitoFigure pose="disenador" size={72} animated={false} />
          </span>
          <p className="m-0 min-w-0 flex-1 text-center text-[15px] leading-6 text-qa-text sm:text-left">
            {t('project.about.guide.invitation')}
          </p>
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
            <Button type="primary" className="!min-h-11" loading={preparing} onClick={() => void start()}>
              {t('project.about.guide.start')}
            </Button>
            <Button className="!min-h-11" onClick={markSeen}>
              {t('project.about.guide.not_now')}
            </Button>
          </div>
        </section>
      )}
      <ConfigProvider theme={prefersReducedMotion() ? { token: { motion: false } } : undefined}>
        <Tour
          open={open && tourSteps.length > 0}
          steps={tourSteps}
          current={current}
          styles={TOUR_STYLES}
          classNames={TOUR_CLASS_NAMES}
          onChange={setCurrent}
          onClose={close}
          onFinish={close}
          indicatorsRender={(index, total) => (
            <span className="flex items-center gap-3">
              <span className="text-sm font-semibold text-qa-secondary">{guideStepCounter(index, total)}</span>
              <span aria-hidden="true" className="flex items-center gap-1.5">
                {Array.from({ length: total }, (_, dot) => (
                  <span
                    key={dot}
                    className={`size-2 rounded-full ${
                      dot === index ? 'bg-qa-primary' : dot < index ? 'bg-qa-accent' : 'bg-qa-border'
                    }`}
                  />
                ))}
              </span>
            </span>
          )}
          scrollIntoViewOptions={{ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }}
        />
      </ConfigProvider>
    </>
  );
}
