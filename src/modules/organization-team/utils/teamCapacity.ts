/** Miembros activos de la organización; `null` si todavía no hay datos del equipo. */
export function countActiveMembers(members?: readonly { status?: string }[]): number | null {
  return members ? members.filter(member => member.status === 'active').length : null;
}

export interface TeamCapacityInput {
  /** Miembros con estado activo. */
  activeMembers: number;
  /** Invitaciones pendientes: la API las cuenta como usuarios ocupados. */
  pendingInvitations: number;
  /** Límite de usuarios del plan; `null` o `undefined` si no hay tope. */
  limit?: number | null;
  plan?: string | null;
}

export interface TeamCapacity {
  occupied: number;
  limit: number | null;
  isFull: boolean;
}

/**
 * Usuarios ocupados frente al límite del plan, contando miembros activos más
 * invitaciones pendientes (igual que la API). Enterprise o sin límite nunca está completo.
 */
export function computeTeamCapacity({
  activeMembers,
  pendingInvitations,
  limit,
  plan,
}: TeamCapacityInput): TeamCapacity {
  const occupied = Math.max(activeMembers, 0) + Math.max(pendingInvitations, 0);
  const hasLimit = plan !== 'enterprise' && typeof limit === 'number' && Number.isFinite(limit);

  return {
    occupied,
    limit: hasLimit ? (limit as number) : null,
    isFull: hasLimit && occupied >= (limit as number),
  };
}
