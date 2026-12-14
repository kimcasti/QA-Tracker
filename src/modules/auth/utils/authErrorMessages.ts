const NETWORK_ERROR = 'No se pudo conectar con el servidor. Inténtalo de nuevo.';
const INVALID_LINK = 'El enlace no es válido o ya caducó. Solicita uno nuevo.';
const EMAIL_TAKEN = 'Ese correo ya está registrado.';
const USERNAME_TAKEN = 'Ese usuario ya está registrado.';

function normalizeKey(message: string) {
  return message.trim().replace(/[.\s]+$/, '').toLowerCase();
}

// Literales de Strapi users-permissions y de la API propia (api/src/api/auth).
const EXACT_TRANSLATIONS: Record<string, string> = {
  'invalid identifier or password': 'Correo, usuario o contraseña incorrectos.',
  'invalid credentials': 'Correo, usuario o contraseña incorrectos.',
  'invalid account credentials': 'Correo, usuario o contraseña incorrectos.',
  'your account email is not confirmed': 'Tu correo aún no está confirmado. Revisa tu bandeja de entrada.',
  'your account has been blocked by an administrator': 'Tu cuenta está bloqueada. Contacta con el administrador.',
  'user blocked': 'Tu cuenta está bloqueada. Contacta con el administrador.',
  'email or username are already taken': 'Ese correo o usuario ya está registrado.',
  'email is already taken': EMAIL_TAKEN,
  'email is already in use': EMAIL_TAKEN,
  'username already taken': USERNAME_TAKEN,
  'username is already taken': USERNAME_TAKEN,
  'username is already in use': USERNAME_TAKEN,
  'incorrect code provided': INVALID_LINK,
  'invalid token': INVALID_LINK,
  'invitation is invalid or expired. request a new invitation email': INVALID_LINK,
  'passwords do not match': 'Las contraseñas no coinciden.',
  'password confirmation does not match': 'Las contraseñas no coinciden.',
  'password must be at least 6 characters long': 'La contraseña debe tener al menos 6 caracteres.',
  'email is required': 'El correo es obligatorio.',
  'failed to fetch': NETWORK_ERROR,
  'network error': NETWORK_ERROR,
};

export function translateAuthError(message: string): string {
  if (typeof message !== 'string') return message;
  const key = normalizeKey(message);
  if (Object.prototype.hasOwnProperty.call(EXACT_TRANSLATIONS, key)) return EXACT_TRANSLATIONS[key];
  if (key.startsWith('too many requests')) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }
  if (key.startsWith('networkerror')) return NETWORK_ERROR;
  return message;
}
