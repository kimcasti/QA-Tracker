/** Iniciales: primera letra de las dos primeras palabras, en mayúsculas; «?» si no hay nombre. */
export function getInitials(name?: string | null): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (!words.length) return '?';
  return words.map(word => Array.from(word)[0].toLocaleUpperCase('es')).join('');
}

/** Texto del pie del subpanel de miembros, con singular/plural. */
export function baseParticipantsLabel(count: number): string {
  return count === 1
    ? '1 participante base asociado al proyecto'
    : `${count} participantes base asociados al proyecto`;
}
