export type AuthMode = 'login' | 'signup' | 'forgot-password' | 'reset-password';

/**
 * Modo inicial al abrir una invitación pendiente. `hasAccount` manda sobre `mode=signup`
 * porque los correos de invitación ya enviados llevan siempre ese parámetro.
 */
export function resolveInvitationAuthMode({
  isResetPasswordRoute,
  requestedMode,
  hasAccount,
}: {
  isResetPasswordRoute: boolean;
  requestedMode: string | null;
  hasAccount?: boolean;
}): AuthMode {
  if (isResetPasswordRoute) return 'reset-password';
  if (requestedMode === 'login' || requestedMode === 'forgot-password') return requestedMode;
  return hasAccount ? 'login' : 'signup';
}
