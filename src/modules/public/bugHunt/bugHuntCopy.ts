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
