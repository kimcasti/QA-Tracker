import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { getCompanionAnchorRect, publishArrival, subscribeCapture, type CaptureDetail } from './bugHuntEvents';
import { PULGON_SRC } from './pulgones';

const FLIGHT_SECONDS = 0.65;
/** Cuánto sube el punto medio de la trayectoria respecto a la recta. */
const ARC_PX = 90;
const SAMPLES = 10;
/** Sin acompañante aún: esquina inferior derecha, sobre el hueco que ocupará. */
const FALLBACK_INSET_PX = 56;

type Flight = { key: number; detail: CaptureDetail; xs: number[]; ys: number[] };

/** Curva cuadrática desde el origen hasta (dx, dy) cuyo punto medio queda `ARC_PX` por encima de la recta. */
function arcPath(dx: number, dy: number): { xs: number[]; ys: number[] } {
  const controlX = dx / 2;
  const controlY = dy / 2 - ARC_PX * 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = i / SAMPLES;
    const inv = 1 - t;
    xs.push(2 * inv * t * controlX + t * t * dx);
    ys.push(2 * inv * t * controlY + t * t * dy);
  }
  return { xs, ys };
}

function targetCenter(): { x: number; y: number } {
  const anchor = getCompanionAnchorRect();
  if (anchor) return { x: anchor.left + anchor.width / 2, y: anchor.top + anchor.height / 2 };
  return { x: window.innerWidth - FALLBACK_INSET_PX, y: window.innerHeight - FALLBACK_INSET_PX };
}

/** Anima una copia del pulgón desde donde se atrapó hasta Bugito y avisa al llegar. */
export function HuntFlight() {
  const reduceMotion = useReducedMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;
  const [flights, setFlights] = useState<Flight[]>([]);
  const nextKey = useRef(1);
  const pendingIds = useRef(new Set<string>());

  useEffect(() => {
    const unsubscribe = subscribeCapture(detail => {
      if (reduceRef.current) {
        // Sin vuelo: se avisa de inmediato, pero después de que todos hayan visto la captura.
        queueMicrotask(() => publishArrival(detail.id));
        return;
      }
      const { rect } = detail;
      const target = targetCenter();
      const { xs, ys } = arcPath(target.x - (rect.left + rect.width / 2), target.y - (rect.top + rect.height / 2));
      pendingIds.current.add(detail.id);
      setFlights(current => [...current, { key: nextKey.current++, detail, xs, ys }]);
    });
    const pending = pendingIds.current;
    return () => {
      unsubscribe();
      // Si la vista cambia en pleno vuelo, nadie se queda esperando.
      pending.forEach(id => publishArrival(id));
      pending.clear();
    };
  }, []);

  const land = (flight: Flight) => {
    pendingIds.current.delete(flight.detail.id);
    setFlights(current => current.filter(item => item.key !== flight.key));
    publishArrival(flight.detail.id);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {flights.map(flight => {
        const { rect, kind, rotate } = flight.detail;
        const uniform = flight.xs.map((_, index) => index / SAMPLES);
        return (
          <motion.img
            key={flight.key}
            src={PULGON_SRC[kind]}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, rotate }}
            initial={{ x: 0, y: 0, scale: 1 }}
            animate={{ x: flight.xs, y: flight.ys, scale: [1, 1.1, 0.35] }}
            transition={{
              x: { duration: FLIGHT_SECONDS, times: uniform, ease: 'linear' },
              y: { duration: FLIGHT_SECONDS, times: uniform, ease: 'linear' },
              scale: { duration: FLIGHT_SECONDS, times: [0, 0.3, 1], ease: 'easeInOut' },
            }}
            onAnimationComplete={() => land(flight)}
          />
        );
      })}
    </div>,
    document.body,
  );
}
