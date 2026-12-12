import {useEffect, useId, useRef, useState, useSyncExternalStore} from 'react';
import {DEFAULT_FONT_SCALE, FONT_SCALES, fontScalePercent, getFontScale, setFontScale, stepFontScale, subscribeFontScale} from '../font-scale';
import {t} from '../strings';

/** Hook para quien necesite el tamaño actual (p. ej. el tema de antd). */
export function useFontScale() {
  return useSyncExternalStore(subscribeFontScale, getFontScale, getFontScale);
}

/** Botón «Aa» con un desplegable para cambiar el tamaño de letra de todo el panel. Se coloca arriba a la derecha. */
export function FontSizeControl() {
  const scale = useFontScale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const percent = t('fontSize.value', {percent: fontScalePercent(scale)});
  const index = FONT_SCALES.indexOf(scale);

  // Escape y clic fuera cierran; el foco vuelve al botón.
  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      button.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    const onPointer = (event: PointerEvent) => {
      if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
      // Si el clic no llevó el foco a otro control, vuelve al botón.
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!active || active === document.body) button.current?.focus();
      });
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) slider.current?.focus();
  }, [open]);

  return (
    <div className="font-size" ref={root}>
      <button
        type="button"
        ref={button}
        className="icon-button font-size-toggle"
        aria-label={t('fontSize.label')}
        title={t('fontSize.label')}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(value => !value)}
      >
        <span aria-hidden="true" className="font-size-glyph">
          A
        </span>
      </button>
      {open && (
        <div className="font-size-panel" id={panelId} role="group" aria-label={t('fontSize.label')}>
          <div className="font-size-row">
            <button type="button" className="icon-button font-size-step" aria-label={t('fontSize.smaller')} onClick={() => setFontScale(stepFontScale(scale, -1))}>
              <span aria-hidden="true" className="font-size-small">
                A
              </span>
            </button>
            <input
              ref={slider}
              className="font-size-slider"
              type="range"
              min={0}
              max={FONT_SCALES.length - 1}
              step={1}
              value={index}
              aria-label={t('fontSize.label')}
              aria-valuetext={percent}
              onChange={event => setFontScale(FONT_SCALES[Number(event.target.value)] ?? DEFAULT_FONT_SCALE)}
            />
            <button type="button" className="icon-button font-size-step" aria-label={t('fontSize.larger')} onClick={() => setFontScale(stepFontScale(scale, 1))}>
              <span aria-hidden="true" className="font-size-big">
                A
              </span>
            </button>
          </div>
          <div className="font-size-row font-size-foot">
            <span className="font-size-value" aria-hidden="true">
              {percent}
            </span>
            <button type="button" className="btn btn-small" disabled={scale === DEFAULT_FONT_SCALE} onClick={() => setFontScale(DEFAULT_FONT_SCALE)}>
              {t('fontSize.reset')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
