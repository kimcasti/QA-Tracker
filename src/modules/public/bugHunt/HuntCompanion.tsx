import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'antd';
import { CloseOutlined, MinusOutlined } from '@ant-design/icons';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import { BUGITO_POSES, type BugitoPose } from '../../../components/bugito/poses';
import { COMPANION_COPY, counterLabel, finalText } from './bugHuntCopy';
import { setCompanionAnchor, subscribeArrival, subscribeCapture } from './bugHuntEvents';
import { HUNT_STAGE_ORDER, huntStage } from './bugHuntProgress';
import { bugHuntStore } from './bugHuntStore';
import { allBugSpecs } from './bugHuntConfig';
import { useBugHunt, useCompanionState, useRespawnCount } from './useBugHunt';

const BUBBLE_MS = 6000;
const REGRESSION_COOLDOWN_MS = 60_000;
/** Si un vuelo no avisa, el contador se pone al día pasado este tiempo. */
const ARRIVAL_FAILSAFE_MS = 1500;
const BURST_PARTICLES = 12;
const CARD_SHADOW = '0 18px 40px -20px color-mix(in srgb, var(--color-qa-primary-deep) 45%, transparent)';
/** El botón de WhatsApp solo existe en la app con sesión, nunca en las vistas públicas. */
const BOTTOM_OFFSET = 'calc(16px + env(safe-area-inset-bottom, 0px))';

const KIND_BY_ID = new Map(allBugSpecs().map(bug => [bug.id, bug.kind] as const));
/** Ventana en la que el texto del bug crítico gana al de la etapa. */
const CRITICAL_WINDOW_MS = 600;

type Bubble = { key: number; text: string; pose?: BugitoPose };

function Counter({ fixed, total }: { fixed: number; total: number }) {
  return (
    <span className="pointer-events-none rounded-full bg-qa-primary-deep px-3 py-1 text-sm font-semibold tabular-nums text-white shadow-md">
      {counterLabel(fixed, total)}
    </span>
  );
}

/** Ráfaga breve de partículas al aparecer la tarjeta final. */
function Burst() {
  const particles = useMemo(
    () =>
      Array.from({ length: BURST_PARTICLES }, (_, index) => {
        const angle = (index / BURST_PARTICLES) * Math.PI * 2 + (index % 2) * 0.2;
        const distance = 90 + (index % 3) * 28;
        return {
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 20,
          accent: index % 2 === 0,
          size: 6 + (index % 3) * 2,
        };
      }),
    [],
  );
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-24 block h-0 w-0">
      {particles.map((particle, index) => (
        <motion.span
          key={index}
          className={`absolute block rounded-full ${particle.accent ? 'bg-qa-accent' : 'bg-white ring-1 ring-qa-accent/40'}`}
          style={{ width: particle.size, height: particle.size, left: -particle.size / 2, top: -particle.size / 2 }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: particle.x, y: particle.y, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      ))}
    </span>
  );
}

/**
 * Bugito, el acompañante de la cacería. No pinta nada hasta la primera captura.
 * Escucha la llegada de cada pulgón (ver `bugHuntEvents.ts`) para saltar, sumar «+1» y actualizar el contador.
 */
export function HuntCompanion() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { awakened, minimized } = useCompanionState();
  const { squashedIds, fixedCount, total } = useBugHunt();
  const respawnCount = useRespawnCount();
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(new Set());
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [finalOpen, setFinalOpen] = useState(false);
  const finalOpenRef = useRef(false);
  finalOpenRef.current = finalOpen;
  const [burstKey, setBurstKey] = useState(0);
  const [plusOnes, setPlusOnes] = useState<number[]>([]);
  const jump = useAnimationControls();
  const anchorRef = useRef<HTMLDivElement>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const bubbleKey = useRef(0);
  const plusKey = useRef(0);
  const touchCount = useRef(0);
  const criticalAt = useRef(Number.NEGATIVE_INFINITY);
  const lastRegression = useRef(Number.NEGATIVE_INFINITY);
  const failsafes = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // El contador y la etapa esperan a que el pulgón llegue; los que siguen en vuelo no cuentan aún.
  let inFlightCount = 0;
  inFlight.forEach(id => {
    if (squashedIds.has(id)) inFlightCount += 1;
  });
  const shownFixed = Math.max(0, fixedCount - inFlightCount);
  const stage = huntStage(shownFixed, total);

  const showBubble = useCallback((text: string, pose?: BugitoPose) => {
    bubbleKey.current += 1;
    setBubble({ key: bubbleKey.current, text, pose });
    clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(null), BUBBLE_MS);
  }, []);

  const doJump = useCallback(() => {
    if (reduceMotion) return;
    void jump.start({ y: [0, -16, 0], transition: { duration: 0.38, ease: 'easeOut' } });
  }, [jump, reduceMotion]);

  useEffect(() => {
    const timers = failsafes.current;
    return () => {
      clearTimeout(bubbleTimer.current);
      timers.forEach(handle => clearTimeout(handle));
      timers.clear();
    };
  }, []);

  // Ancla del vuelo: dónde debe aterrizar el pulgón.
  useEffect(() => {
    if (!awakened) return undefined;
    setCompanionAnchor(() => {
      const element = anchorRef.current;
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, width: box.width, height: box.height };
    });
    return () => setCompanionAnchor(null);
  }, [awakened]);

  // Captura → el contador espera; llegada → salto, «+1» y contador al día.
  useEffect(() => {
    const clearId = (id: string) => {
      const handle = failsafes.current.get(id);
      if (handle) clearTimeout(handle);
      failsafes.current.delete(id);
      setInFlight(current => {
        if (!current.has(id)) return current;
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    };
    const offCapture = subscribeCapture(detail => {
      setInFlight(current => new Set(current).add(detail.id));
      failsafes.current.set(
        detail.id,
        setTimeout(() => clearId(detail.id), ARRIVAL_FAILSAFE_MS),
      );
    });
    const offArrival = subscribeArrival(id => {
      clearId(id);
      doJump();
      if (KIND_BY_ID.get(id) === 'critico') {
        criticalAt.current = Date.now();
        showBubble(COMPANION_COPY.critical);
      }
      if (!reduceMotion) {
        plusKey.current += 1;
        const key = plusKey.current;
        setPlusOnes(current => [...current, key]);
      }
    });
    return () => {
      offCapture();
      offArrival();
    };
  }, [doJump, reduceMotion, showBubble]);

  // Globo al cambiar de etapa (no en cada captura). Solo al avanzar, o al volver a empezar.
  const previousStage = useRef(stage.id);
  useEffect(() => {
    const before = previousStage.current;
    previousStage.current = stage.id;
    if (before === stage.id || !awakened) return;
    if (stage.id === 'completa') {
      setBubble(null);
      setPlusOnes([]);
      setFinalOpen(true);
      setBurstKey(key => key + 1);
      return;
    }
    // La tarjeta final queda abierta hasta que se cierre; entretanto no hay globos de etapa.
    if (finalOpenRef.current) return;
    const advanced = HUNT_STAGE_ORDER.indexOf(stage.id) > HUNT_STAGE_ORDER.indexOf(before);
    if (Date.now() - criticalAt.current < CRITICAL_WINDOW_MS) return;
    if (advanced || stage.id === 'cero') showBubble(stage.message);
  }, [stage.id, stage.message, awakened, showBubble]);

  // Regresión: un bug reaparece estando Bugito despierto (como mucho una vez por minuto).
  const previousRespawn = useRef(respawnCount);
  useEffect(() => {
    if (previousRespawn.current === respawnCount) return;
    previousRespawn.current = respawnCount;
    // Con la tarjeta final abierta las reapariciones se ignoran (ni globo ni margen de 60 s).
    if (!awakened || finalOpenRef.current) return;
    const now = Date.now();
    if (now - lastRegression.current < REGRESSION_COOLDOWN_MS) return;
    lastRegression.current = now;
    showBubble(COMPANION_COPY.regression, 'sorpresa');
  }, [respawnCount, awakened, showBubble]);

  if (!awakened) return null;

  const pose = bubble?.pose ?? stage.pose;
  const toggle = (value: boolean) => bugHuntStore.setMinimized(value);

  const handleTouch = () => {
    doJump();
    showBubble(COMPANION_COPY.touch[touchCount.current % COMPANION_COPY.touch.length]);
    touchCount.current += 1;
  };

  const replay = () => {
    bugHuntStore.reset();
    setFinalOpen(false);
  };

  const bubbleView = bubble && !finalOpen ? (
    <motion.div
      key={bubble.key}
      className="pointer-events-none relative rounded-2xl border border-qa-border bg-qa-card px-4 py-3 text-sm leading-snug text-qa-text"
      style={{ maxWidth: 'min(260px, calc(100vw - 32px))', boxShadow: CARD_SHADOW }}
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
    >
      {bubble.text}
      <span
        aria-hidden="true"
        className="absolute -bottom-1.5 right-10 h-3 w-3 rotate-45 border-b border-r border-qa-border bg-qa-card"
      />
    </motion.div>
  ) : null;

  const plusOnesView = plusOnes.map(key => (
    <motion.span
      key={key}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-0 text-base font-bold text-qa-accent"
      initial={{ y: 0, opacity: 0 }}
      animate={{ y: -34, opacity: [0, 1, 0] }}
      transition={{ duration: 0.9, ease: 'easeOut' }}
      onAnimationComplete={() => setPlusOnes(current => current.filter(item => item !== key))}
    >
      +1
    </motion.span>
  ));

  let body;
  if (finalOpen) {
    body = (
      <motion.section
        key="final"
        aria-label={COMPANION_COPY.finalTitle}
        className="pointer-events-auto relative w-full rounded-2xl border border-qa-border bg-qa-card p-5 text-center"
        style={{ maxWidth: 'min(320px, calc(100vw - 32px))', boxShadow: CARD_SHADOW }}
        initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22 }}
      >
        <button
          type="button"
          aria-label={COMPANION_COPY.closeFinal}
          onClick={() => setFinalOpen(false)}
          className="absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-qa-secondary hover:bg-qa-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent"
        >
          <CloseOutlined aria-hidden="true" />
        </button>
        <div ref={anchorRef} className="mx-auto w-fit">
          <BugitoFigure pose="reconocimiento" size={120} />
        </div>
        {reduceMotion ? null : <Burst key={burstKey} />}
        <p className="qa-display m-0 mt-3 text-xl">{COMPANION_COPY.finalTitle}</p>
        <p className="m-0 mt-2 text-sm text-qa-secondary">{finalText(total)}</p>
        <div className="mt-4 grid gap-2">
          <Button type="primary" size="large" block onClick={() => navigate('/auth?mode=signup')}>
            {COMPANION_COPY.finalSignup}
          </Button>
          <Button size="large" block onClick={replay}>
            {COMPANION_COPY.finalReplay}
          </Button>
        </div>
      </motion.section>
    );
  } else if (minimized) {
    const face = BUGITO_POSES[pose].src;
    body = (
      <div key="min" className="flex items-center gap-2">
        <Counter fixed={shownFixed} total={total} />
        <motion.div animate={jump} ref={anchorRef} className="pointer-events-auto relative h-12 w-12">
          <button
            type="button"
            aria-label={COMPANION_COPY.show}
            aria-expanded={false}
            onClick={() => toggle(false)}
            className="block h-12 w-12 cursor-pointer overflow-hidden rounded-full border border-qa-border bg-qa-card p-0 shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent"
          >
            <img src={face} alt="" draggable={false} className="block h-full w-full object-cover object-top" />
          </button>
          {plusOnesView}
        </motion.div>
      </div>
    );
  } else {
    body = (
      <div key="exp" className="flex flex-col items-end gap-2">
        <motion.div animate={jump} ref={anchorRef} className="pointer-events-auto relative">
          <button
            type="button"
            aria-label="Bugito"
            onClick={handleTouch}
            className="block cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent"
          >
            <BugitoFigure pose={pose} size={96} />
          </button>
          {plusOnesView}
        </motion.div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={COMPANION_COPY.minimize}
            aria-expanded={true}
            onClick={() => toggle(true)}
            className="pointer-events-auto relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-qa-border bg-qa-card p-0 text-qa-secondary shadow-sm before:absolute before:-inset-2 before:content-[''] hover:text-qa-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent"
          >
            <MinusOutlined aria-hidden="true" className="text-xs" />
          </button>
          <Counter fixed={shownFixed} total={total} />
        </div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none fixed right-4 z-40 flex flex-col items-end gap-2"
      style={{ bottom: BOTTOM_OFFSET }}
    >
      <div aria-live="polite" className="flex flex-col items-end">
        {bubbleView}
      </div>
      {body}
    </div>
  );
}
