import { RESPAWN_MS } from './bugHuntStore';

function respawnLabel(): string {
  const minutes = Math.round(RESPAWN_MS / 60_000);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
}

/** Dos líneas del tooltip de un bug aplastado. */
export function huntTooltipLines(fixed: number, total: number): { title: string; detail: string } {
  const remaining = total - fixed;
  if (remaining <= 0) {
    return {
      title: `Corregiste los ${total} bugs`,
      detail: `Sitio limpio… durante ${respawnLabel()}.`,
    };
  }
  return {
    title: `Corregiste ${fixed} de ${total} bugs`,
    detail:
      remaining === 1
        ? `Queda 1 escondido por el sitio. Date prisa: vuelve a los ${respawnLabel()}.`
        : `Quedan ${remaining} escondidos por el sitio. Date prisa: vuelven a los ${respawnLabel()}.`,
  };
}

/** Textos de Bugito, el acompañante de la cacería. */
export const COMPANION_COPY = {
  regression: '¡Oh, no! Volvió un bug. ¡Tenemos una regresión!',
  /** Se alternan al tocar a Bugito. */
  touch: ['¡Ey, ey! ¡A mí no! Soy del equipo de QA.', '¡Soy el único bug que debes conservar!'],
  critical: '¡Atrapaste al bug crítico! Ese ya no llega a producción.',
  finalTitle: '¡Detective de calidad!',
  finalSignup: 'Probar QA Tracker gratis',
  finalReplay: 'Volver a jugar',
  minimize: 'Minimizar a Bugito',
  show: 'Mostrar a Bugito',
  closeFinal: 'Cerrar',
} as const;

export function finalText(total: number): string {
  return `Atrapaste los ${total} bugs del sitio. ¿Te imaginas todo lo que podrías hacer con QA Tracker?`;
}

export function counterLabel(fixed: number, total: number): string {
  return `${fixed} / ${total} bugs`;
}

export function respawnPeriodLabel(): string {
  return respawnLabel();
}
