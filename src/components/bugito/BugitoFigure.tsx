import { useEffect, useRef, useState } from 'react';
import type { AnimationItem } from 'lottie-web/build/player/lottie_light';
import { BUGITO_MOTION_PADDING, buildBugitoAnimation } from './bugitoMotion';
import { BUGITO_POSES, type BugitoPose } from './poses';

interface BugitoFigureProps {
  pose: BugitoPose;
  /** Alto en píxeles CSS. */
  size?: number;
  alt?: string;
  className?: string;
  /** Anima la figura con Lottie. Con `false` o con movimiento reducido solo se pinta la imagen. */
  animated?: boolean;
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * La imagen estática se pinta siempre y de inmediato (reserva el hueco y hace de póster).
 * La animación Lottie se monta encima cuando está lista y solo se reproduce mientras es visible.
 */
export function BugitoFigure({ pose, size = 120, alt, className, animated = true }: BugitoFigureProps) {
  const [failed, setFailed] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const lottieRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const container = lottieRef.current;
    if (!animated || !wrapper || !container || prefersReducedMotion()) return undefined;

    let disposed = false;
    let started = false;
    let visible = false;
    let animation: AnimationItem | null = null;
    let loadObserver: IntersectionObserver | null = null;
    let playObserver: IntersectionObserver | null = null;

    const sync = () => {
      try {
        if (!animation) return;
        if (visible) animation.play();
        else animation.pause();
      } catch {
        // Se queda lo que haya en pantalla.
      }
    };

    const onLoaded = () => {
      if (imageRef.current) imageRef.current.style.opacity = '0';
      sync();
    };

    const start = async () => {
      if (started) return;
      started = true;
      loadObserver?.disconnect();
      try {
        const player = await import('lottie-web/build/player/lottie_light');
        if (disposed) return;
        container.replaceChildren();
        animation = player.default.loadAnimation({
          container,
          renderer: 'svg',
          loop: true,
          autoplay: false,
          animationData: buildBugitoAnimation(pose, BUGITO_POSES[pose]),
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        animation.addEventListener('DOMLoaded', onLoaded);
        sync();
      } catch {
        // Sin animación queda la imagen estática.
      }
    };

    try {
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
        loadObserver.observe(wrapper);
        playObserver.observe(wrapper);
      }
    } catch {
      // Sin animación queda la imagen estática.
    }

    return () => {
      disposed = true;
      loadObserver?.disconnect();
      playObserver?.disconnect();
      try {
        animation?.destroy();
      } catch {
        // Nada que limpiar.
      }
      animation = null;
      container.replaceChildren();
      if (imageRef.current) imageRef.current.style.opacity = '';
    };
  }, [pose, animated]);

  if (failed) return null;

  const { src, width, height } = BUGITO_POSES[pose];
  const decorative = alt === undefined;
  const pad = BUGITO_MOTION_PADDING;
  const imageWidth = Math.round((size * width) / height);

  return (
    <span
      ref={wrapperRef}
      className={`relative mx-auto block max-w-full select-none${className ? ` ${className}` : ''}`}
      style={{ width: imageWidth, aspectRatio: `${width} / ${height}` }}
    >
      <img
        ref={imageRef}
        src={src}
        width={imageWidth}
        height={size}
        alt={alt ?? ''}
        aria-hidden={decorative ? true : undefined}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="block h-auto w-full"
      />
      <span
        ref={lottieRef}
        aria-hidden="true"
        className="pointer-events-none absolute block"
        style={{
          left: `${-(pad / width) * 100}%`,
          width: `${((width + pad * 2) / width) * 100}%`,
          top: `${-(pad / height) * 100}%`,
          height: `${((height + pad * 2) / height) * 100}%`,
        }}
      />
    </span>
  );
}
