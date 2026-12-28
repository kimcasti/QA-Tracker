import { tr } from '../../../i18n/format';

const NETWORK_ERROR = 'apiErrors.auth.network';
const INVALID_LINK = 'apiErrors.auth.invalidLink';
const EMAIL_TAKEN = 'apiErrors.auth.emailTaken';
const USERNAME_TAKEN = 'apiErrors.auth.usernameTaken';
const WRONG_CREDENTIALS = 'apiErrors.auth.wrongCredentials';
const ACCOUNT_BLOCKED = 'apiErrors.auth.accountBlocked';
const PASSWORDS_MISMATCH = 'apiErrors.auth.passwordsMismatch';

function normalizeKey(message: string) {
  return message.trim().replace(/[.\s]+$/, '').toLowerCase();
}

// Literales de Strapi users-permissions y de la API propia (api/src/api/auth).
// El valor es la clave del texto: se resuelve al mostrarlo para respetar el idioma activo.
const EXACT_TRANSLATIONS: Record<string, string> = {
  'invalid identifier or password': WRONG_CREDENTIALS,
  'invalid credentials': WRONG_CREDENTIALS,
  'invalid account credentials': WRONG_CREDENTIALS,
  'your account email is not confirmed': 'apiErrors.auth.emailNotConfirmed',
  'your account has been blocked by an administrator': ACCOUNT_BLOCKED,
  'user blocked': ACCOUNT_BLOCKED,
  'email or username are already taken': 'apiErrors.auth.emailOrUsernameTaken',
  'email is already taken': EMAIL_TAKEN,
  'email is already in use': EMAIL_TAKEN,
  'username already taken': USERNAME_TAKEN,
  'username is already taken': USERNAME_TAKEN,
  'username is already in use': USERNAME_TAKEN,
  'incorrect code provided': INVALID_LINK,
  'invalid token': INVALID_LINK,
  'invitation is invalid or expired. request a new invitation email': INVALID_LINK,
  'passwords do not match': PASSWORDS_MISMATCH,
  'password confirmation does not match': PASSWORDS_MISMATCH,
  'password must be at least 6 characters long': 'apiErrors.auth.passwordTooShort',
  'email is required': 'apiErrors.auth.emailRequired',
  'failed to fetch': NETWORK_ERROR,
  'network error': NETWORK_ERROR,
};

export function isEmailTakenError(message: string): boolean {
  return typeof message === 'string' && EXACT_TRANSLATIONS[normalizeKey(message)] === EMAIL_TAKEN;
}

export function translateAuthError(message: string): string {
  if (typeof message !== 'string') return message;
  const key = normalizeKey(message);
  if (Object.prototype.hasOwnProperty.call(EXACT_TRANSLATIONS, key)) return tr(EXACT_TRANSLATIONS[key]);
  if (key.startsWith('too many requests')) return tr('apiErrors.auth.tooManyRequests');
  if (key.startsWith('networkerror')) return tr(NETWORK_ERROR);
  return message;
}
