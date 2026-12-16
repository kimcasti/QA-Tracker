import { useRef, type CSSProperties, type MouseEvent } from 'react';
import { Tooltip } from 'antd';
import { useReducedMotion } from 'motion/react';
import { huntTooltipLines } from './bugHuntCopy';
import type { PulgonKind } from './bugHuntConfig';
import { publishCapture } from './bugHuntEvents';
import { bugHuntStore } from './bugHuntStore';
import { PULGON_SRC } from './pulgones';
import { useBugHunt, useIsSquashed } from './useBugHunt';

/** Lado mínimo del área sensible. */
const MIN_HIT_PX = 44;
/** Son caras: el giro del spec se limita para que no queden boca abajo. */
const MAX_TILT_DEG = 25;
const MARK_SCALE = 0.6;
const MARK_MIN_PX = 18;
const MARK_OPACITY = 0.55;
const TOOLTIP_SHADOW = '0 10px 30px -12px color-mix(in srgb, var(--color-qa-primary-deep) 45%, transparent)';

export type HuntBugProps = {
  id: string;
  kind: PulgonKind;
  /** Lado del pulgón en px. */
  size: number;
  rotate: number;
  /** Opacidad del spec; en reposo el pulgón se pinta al doble (el crítico al triple), máx. 0,9. */
  opacity: number;
  /** Posición del centro (el componente es `absolute`). */
  position: CSSProperties;
  /** Clases de visibilidad responsive. */
  visible?: string;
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

/** Marca discreta que queda donde estaba el pulgón: un check dentro de un aro. */
function CaughtMark({ side }: { side: number }) {
  return (
    <svg
      focusable="false"
      aria-hidden="true"
      width={side}
      height={side}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="absolute max-w-none text-qa-accent"
      style={{ opacity: MARK_OPACITY }}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M7.5 12.5 L10.5 15.5 L16.5 9" />
    </svg>
  );
}

export function HuntBug({ id, kind, size, rotate, opacity, position, visible = '', tooltipPlacement = 'top' }: HuntBugProps) {
  const reduceMotion = useReducedMotion();
  const isSquashed = useIsSquashed(id);
  const hitRef = useRef<HTMLDivElement>(null);

  const hit = Math.max(size, MIN_HIT_PX);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    // Nunca debe propagarse: el reverso de una tarjeta de precios también escucha clics.
    event.stopPropagation();
    if (isSquashed) return;
    if (!bugHuntStore.squash(id)) return;
    const box = hitRef.current?.getBoundingClientRect();
    if (!box) return;
    // La zona de clic no gira: su centro es el del pulgón y su ancho da la escala en pantalla.
    const scale = box.width / hit;
    const width = size * scale;
    const height = size * scale;
    publishCapture({
      id,
      kind,
      rotate: tilt,
      rect: {
        left: box.left + (box.width - width) / 2,
        top: box.top + (box.height - height) / 2,
        width,
        height,
      },
    });
  };

  const tilt = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, rotate));
  const markSide = Math.max(MARK_MIN_PX, size * MARK_SCALE);
  const restOpacity = Math.min(0.9, opacity * (kind === 'critico' ? 3 : 2));
  const transitionClass = reduceMotion ? '' : 'transition-[opacity,scale] duration-150';

  return (
    <Tooltip
      title={isSquashed ? <TooltipBody /> : null}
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
        ref={hitRef}
        className={`pointer-events-auto absolute ${visible} ${isSquashed ? 'cursor-default' : 'group cursor-pointer'}`}
        style={{ ...position, width: hit, height: hit }}
        onClick={handleClick}
      >
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ transform: `rotate(${tilt}deg)` }}
        >
          <img
            src={PULGON_SRC[kind]}
            alt=""
            draggable={false}
            width={size}
            height={size}
            className={`relative max-w-none shrink-0 select-none ${transitionClass} ${
              isSquashed ? 'opacity-0' : 'opacity-(--bug-rest) group-hover:scale-[1.08] group-hover:opacity-100'
            }`}
            style={{ width: size, height: size, '--bug-rest': restOpacity } as CSSProperties}
          />
        </div>
        {isSquashed ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <CaughtMark side={markSide} />
          </div>
        ) : null}
      </div>
    </Tooltip>
  );
}
