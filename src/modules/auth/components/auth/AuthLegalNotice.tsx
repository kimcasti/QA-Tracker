import { Link } from 'react-router-dom';

const linkClass =
  'rounded-sm font-semibold text-qa-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent';

export function AuthLegalNotice() {
  return (
    <p className="m-0 mt-4 text-center text-sm leading-6 text-qa-secondary">
      Al continuar aceptas los{' '}
      <Link to="/terminos" className={linkClass}>
        Términos
      </Link>{' '}
      y la{' '}
      <Link to="/privacidad" className={linkClass}>
        Política de Privacidad
      </Link>{' '}
      de QA Tracker.
    </p>
  );
}
