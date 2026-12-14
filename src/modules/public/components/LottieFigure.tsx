import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import type { AnimationItem } from 'lottie-web/build/player/lottie_light';

type LottieFigureProps = {
  /** Import dinámico del JSON de la animación (`() => import('./x.json')`). */
  load: () => Promise<{ default: unknown }>;
  /** Tamaño del lienzo de la animación: reserva el hueco con `aspect-ratio`. */
  width: number;
  height: number;
  /** Fotograma que se muestra en reposo (con movimiento reducido no se reproduce). */
  restFrame: number;
  /** Si falta, la figura es decorativa y se oculta a los lectores de pantalla. */
  label?: string;
  className?: string;
};

/**
 * Animación Lottie con carga diferida doble: el reproductor (`lottie-web` ligero, solo SVG) y el JSON
 * se descargan cuando el hueco se acerca a la pantalla, y solo se reproduce mientras es visible.
 */
export function LottieFigure({ load, width, height, restFrame, label, className }: LottieFigureProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef(load);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let disposed = false;
    let started = false;
    let visible = false;
    let animation: AnimationItem | null = null;
    let loadObserver: IntersectionObserver | null = null;
    let playObserver: IntersectionObserver | null = null;

    const sync = () => {
      if (!animation) return;
      if (reducedMotion) {
        animation.goToAndStop(restFrame, true);
      } else if (visible) {
        animation.play();
      } else {
        animation.pause();
      }
    };

    const start = async () => {
      if (started) return;
      started = true;
      loadObserver?.disconnect();
      try {
        const [player, data] = await Promise.all([import('lottie-web/build/player/lottie_light'), loadRef.current()]);
        if (disposed) return;
        container.replaceChildren();
        // lottie-web modifica los datos que recibe: se le pasa una copia para poder volver a montar.
        animation = player.default.loadAnimation({
          container,
          renderer: 'svg',
          loop: true,
          autoplay: false,
          animationData: structuredClone(data.default),
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        animation.addEventListener('DOMLoaded', sync);
        sync();
      } catch {
        // Sin animación el hueco simplemente queda vacío.
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      visible = true;
      void start();
    } else {
      loadObserver = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) void start();
        },
        { rootMargin: '200px' },
      );
      playObserver = new IntersectionObserver(entries => {
        const last = entries[entries.length - 1];
        if (!last) return;
        visible = last.isIntersecting;
        sync();
      });
      loadObserver.observe(container);
      playObserver.observe(container);
    }

    return () => {
      disposed = true;
      loadObserver?.disconnect();
      playObserver?.disconnect();
      animation?.destroy();
      animation = null;
      container.replaceChildren();
    };
  }, [reducedMotion, restFrame]);

  return (
    <div
      ref={containerRef}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`w-full overflow-hidden ${className ?? ''}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    />
  );
}
