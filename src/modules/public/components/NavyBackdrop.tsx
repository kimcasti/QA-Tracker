import { useId, type CSSProperties } from 'react';
import { BACKDROPS, type BackdropId } from '../bugHunt/bugHuntConfig';
import { HuntBug } from '../bugHunt/HuntBug';

/**
 * Fondo marino compartido por el héroe de la landing, el cierre y la página de acceso.
 * La superficie aporta el degradado; `NavyBackdropDecor` añade, como textura casi
 * imperceptible, lupas arriba y bugs abajo (QA buscándolos). Todo con tonos de marca.
 * Los bugs son el huevo de pascua de la cacería (ver `../bugHunt`).
 */
export const PUBLIC_NAVY_SURFACE =
  'relative isolate overflow-hidden text-white bg-[image:radial-gradient(60rem_40rem_at_100%_0%,color-mix(in_srgb,var(--color-qa-accent)_12%,transparent),transparent_70%),radial-gradient(50rem_36rem_at_0%_100%,color-mix(in_srgb,var(--color-qa-primary-deep)_60%,transparent),transparent_70%),linear-gradient(to_bottom_right,var(--color-qa-primary-deep),var(--color-qa-primary))]';

export type NavyBackdropVariant = BackdropId;

const SHAPE_PROPS = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  vectorEffect: 'non-scaling-stroke',
} as const;

export function NavyBackdropDecor({ variant = 'hero' }: { variant?: NavyBackdropVariant }) {
  const { lupas, bugs } = BACKDROPS[variant];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const lupaId = `navy-decor-lupa-${uid}`;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 text-white">
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          <symbol id={lupaId} viewBox="0 0 100 100">
            <circle cx="40" cy="40" r="28" {...SHAPE_PROPS} />
            <line x1="60" y1="60" x2="90" y2="90" {...SHAPE_PROPS} />
          </symbol>
        </defs>
      </svg>
      {lupas.map(lupa => (
        <svg
          key={`lupa-${lupa.left}-${lupa.top}`}
          focusable="false"
          width={lupa.size}
          height={lupa.size}
          viewBox="0 0 100 100"
          className={`absolute ${lupa.mobile ? '' : 'hidden sm:block'}`}
          style={{
            left: `${lupa.left}%`,
            top: `${lupa.top}%`,
            opacity: lupa.opacity,
            transform: `translate(-50%, -50%) rotate(${lupa.rotate}deg)`,
          }}
        >
          <use href={`#${lupaId}`} width="100" height="100" />
        </svg>
      ))}
      {bugs.flatMap(bug => {
        const slot = bug.mobileSlot;
        const desktop = (
          <HuntBug
            key={bug.id}
            id={bug.id}
            kind={bug.kind}
            size={bug.size}
            rotate={bug.rotate}
            opacity={bug.opacity}
            position={{ left: `${bug.left}%`, top: `${bug.top}%`, transform: 'translate(-50%, -50%)' }}
            visible={slot || !bug.mobile ? 'hidden sm:block' : ''}
          />
        );
        if (!slot) return [desktop];
        const slotPosition: CSSProperties = {
          left: `${slot.left}%`,
          transform: 'translateX(-50%)',
          ...(slot.bottom !== undefined ? { bottom: slot.bottom } : { top: slot.top }),
        };
        return [
          desktop,
          <HuntBug
            key={`${bug.id}-m`}
            id={bug.id}
            kind={bug.kind}
            size={slot.size}
            rotate={slot.rotate}
            opacity={bug.opacity}
            position={slotPosition}
            visible="sm:hidden"
          />,
        ];
      })}
    </div>
  );
}
