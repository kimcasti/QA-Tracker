import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Tooltip } from 'antd';
import { motion, useReducedMotion } from 'motion/react';
import { huntTooltipLines } from './bugHuntCopy';
import { bugHuntStore } from './bugHuntStore';
import { useBugHunt, useIsSquashed, useLastSquashedId } from './useBugHunt';

/** Tiempo que el tooltip queda abierto justo después de aplastar un bug. */
const AUTO_OPEN_MS = 3500;
/** Lado mínimo del área sensible. */
const MIN_HIT_PX = 44;
/** Salpicadura de dibujo animado: masa central ~0,8 × el bug, puntas de los brazos largos ~1,6 ×. */
const SPLAT_SCALE = 1.65;
const SPLAT_GLOW = 'drop-shadow(0 0 3px color-mix(in srgb, var(--color-qa-splat) 60%, transparent))';
const TOOLTIP_SHADOW = '0 10px 30px -12px color-mix(in srgb, var(--color-qa-primary-deep) 45%, transparent)';

const SHAPE_PROPS = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  vectorEffect: 'non-scaling-stroke',
} as const;

function BugShape() {
  return (
    <>
      <ellipse cx="50" cy="60" rx="18" ry="26" {...SHAPE_PROPS} />
      <circle cx="50" cy="28" r="8" {...SHAPE_PROPS} />
      <path d="M46 22 L38 10 M54 22 L62 10" {...SHAPE_PROPS} />
      <path d="M33 50 L16 42 M32 62 L12 62 M34 74 L16 84" {...SHAPE_PROPS} />
      <path d="M67 50 L84 42 M68 62 L88 62 M66 74 L84 84" {...SHAPE_PROPS} />
    </>
  );
}

export type HuntBugTone = 'onDark' | 'onLight';

export type HuntBugProps = {
  id: string;
  /** Lado del dibujo en px. */
  size: number;
  rotate: number;
  /** Opacidad del trazo en reposo. */
  opacity: number;
  /** Posición del centro (el componente es `absolute`). */
  position: CSSProperties;
  /** Clases de visibilidad responsive. */
  visible?: string;
  tone?: HuntBugTone;
  /** Colocación del tooltip respecto al bug. */
  tooltipPlacement?: 'top' | 'bottom';
};

function TooltipBody() {
  const { fixedCount, total } = useBugHunt();
  const { title, detail } = huntTooltipLines(fixedCount, total);
  return (
    <div className="font-public">
      <p className="m-0 font-semibold text-qa-text">{title}</p>
      <p className="m-0 mt-1 text-sm leading-snug text-qa-secondary">{detail}</p>
    </div>
  );
}

export function HuntBug({ id, size, rotate, opacity, position, visible = '', tone = 'onDark', tooltipPlacement = 'top' }: HuntBugProps) {
  const reduceMotion = useReducedMotion();
  const isSquashed = useIsSquashed(id);
  const isLastSquashed = useLastSquashedId() === id;
  const [autoOpen, setAutoOpen] = useState(false);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(autoTimer.current), []);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    // Nunca debe propagarse: el reverso de una tarjeta de precios también escucha clics.
    event.stopPropagation();
    if (isSquashed) return;
    if (bugHuntStore.squash(id)) {
      setAutoOpen(true);
      clearTimeout(autoTimer.current);
      autoTimer.current = setTimeout(() => setAutoOpen(false), AUTO_OPEN_MS);
    }
  };

  const hit = Math.max(size, MIN_HIT_PX);
  const splatSize = size * SPLAT_SCALE;
  const transitionClass = reduceMotion ? '' : 'transition-[color,opacity] duration-150';
  const restTone = tone === 'onDark' ? 'text-white' : 'text-qa-primary';

  return (
    <Tooltip
      title={isSquashed ? <TooltipBody /> : null}
      open={autoOpen && isSquashed && isLastSquashed ? true : undefined}
      placement={tooltipPlacement}
      color="var(--color-qa-card)"
      rootClassName="qa-public font-public"
      styles={{
        root: { maxWidth: 260 },
        container: { padding: '10px 14px', borderRadius: 10, boxShadow: TOOLTIP_SHADOW },
      }}
    >
      {/* Zona de clic sin girar; solo el dibujo interior lleva la rotación. */}
      <div
        className={`pointer-events-auto absolute ${visible} ${isSquashed ? 'cursor-default' : 'group cursor-pointer'}`}
        style={{ ...position, width: hit, height: hit }}
        onClick={handleClick}
      >
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ transform: `rotate(${rotate}deg)` }}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.svg
              focusable="false"
              width={splatSize}
              height={splatSize}
              viewBox="0 0 100 100"
              className="max-w-none shrink-0 text-qa-splat"
              style={{ filter: SPLAT_GLOW }}
              initial={false}
              animate={isSquashed ? { scale: [0.3, 1.12, 1], opacity: 0.85 } : { scale: 0.3, opacity: 0 }}
              transition={
                isSquashed
                  ? { duration: reduceMotion ? 0 : 0.18, times: [0, 0.6, 1], ease: 'easeOut' }
                  : { duration: reduceMotion ? 0 : 0.4 }
              }
            >
              <path d="M79.8 50.7 C82.4 52.0 81.4 54.0 83.9 55.4 C86.0 56.7 87.1 54.5 88.8 55.6 C92.2 58.0 93.4 63.1 91.6 66.7 C89.7 70.4 85.4 71.4 82.0 69.0 C80.3 67.9 81.5 65.7 79.3 64.3 C76.8 62.9 75.8 64.9 73.3 63.5 C71.2 64.6 71.5 67.3 71.0 69.7 C72.4 71.2 73.5 70.3 74.9 71.8 C78.8 75.7 78.7 81.7 74.5 85.2 C70.2 88.8 63.4 88.6 59.6 84.7 C58.2 83.1 59.3 82.2 58.0 80.6 C52.5 80.3 47.4 78.4 42.2 78.6 C38.7 82.8 36.9 81.4 33.1 85.2 C31.3 87.0 32.4 87.9 30.9 89.2 C29.0 90.8 25.7 90.9 23.8 89.3 C21.9 87.7 22.0 85.2 23.9 83.6 C25.4 82.2 26.6 83.2 28.5 81.5 C32.3 77.6 30.6 76.2 34.1 72.1 C33.7 70.3 32.9 69.1 31.0 68.9 C27.9 71.6 26.5 69.9 23.5 72.6 C21.7 74.4 23.1 76.1 21.7 77.5 C19.1 80.4 15.0 80.4 12.6 77.4 C10.2 74.4 10.3 69.5 12.9 66.6 C14.3 65.2 15.7 66.9 17.5 65.2 C20.5 62.4 19.1 60.7 22.2 58.1 C22.4 52.3 20.5 46.5 20.7 40.3 C19.8 39.4 18.7 40.4 17.8 39.5 C14.0 35.1 14.4 28.0 18.5 23.9 C22.6 19.8 28.8 20.3 32.7 24.6 C33.6 25.6 32.5 26.6 33.4 27.6 C37.4 26.5 41.5 26.8 44.7 24.7 C44.2 21.7 46.4 21.4 45.8 18.5 C45.2 16.0 42.9 16.4 42.4 14.4 C41.1 10.3 43.3 6.4 47.6 5.8 C51.8 5.2 56.6 8.1 57.9 12.2 C58.4 14.2 56.1 14.5 56.7 16.9 C57.3 19.9 59.5 19.6 59.9 22.5 C62.5 24.9 65.9 25.7 69.4 26.8 C73.3 24.5 74.4 26.3 78.5 24.2 C80.8 23.1 80.1 22.0 81.9 21.2 C84.2 20.2 87.2 21.2 88.5 23.3 C89.8 25.4 89.0 27.9 86.7 28.8 C84.8 29.7 84.2 28.6 81.9 29.6 C77.8 31.8 79.0 33.6 75.1 35.9 C76.0 41.0 78.3 45.6 79.8 50.7 Z" fill="currentColor" />
              <circle cx="51.4" cy="91.0" r="5.0" fill="currentColor" />
              <circle cx="31.4" cy="13.5" r="4.8" fill="currentColor" />
              <circle cx="84.3" cy="75.9" r="1.9" fill="currentColor" />
              <circle cx="90.9" cy="40.6" r="2.6" fill="currentColor" />
              <ellipse cx="7.0" cy="48.5" rx="3.4" ry="1.9" transform="rotate(182 7.0 48.5)" fill="currentColor" />
              <ellipse cx="69.5" cy="11.7" rx="3.0" ry="1.7" transform="rotate(297 69.5 11.7)" fill="currentColor" />
            </motion.svg>
          </div>
          <motion.svg
            focusable="false"
            width={size}
            height={size}
            viewBox="0 0 100 100"
            className={`relative shrink-0 ${transitionClass} ${
              isSquashed
                ? 'text-qa-primary-deep opacity-70'
                : `${restTone} opacity-(--bug-rest) group-hover:text-qa-danger group-hover:opacity-95`
            }`}
            style={{ '--bug-rest': opacity } as CSSProperties}
            initial={false}
            animate={
              isSquashed
                ? { scaleX: [1, 1.5, 1.3, 1.35], scaleY: [1, 0.1, 0.24, 0.18] }
                : { scaleX: 1, scaleY: 1 }
            }
            transition={
              isSquashed
                ? { duration: reduceMotion ? 0 : 0.22, times: [0, 0.4, 0.7, 1], ease: 'easeOut' }
                : { duration: reduceMotion ? 0 : 0.4 }
            }
          >
            <BugShape />
          </motion.svg>
        </div>
      </div>
    </Tooltip>
  );
}
