import { Trans } from 'react-i18next';
import { Link } from 'react-router-dom';

const linkClass =
  'rounded-sm font-semibold text-qa-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent';

export function AuthLegalNotice() {
  return (
    <p className="m-0 mt-4 text-center text-sm leading-6 text-qa-secondary">
      <Trans
        i18nKey="admin.auth.legal.prefix"
        components={{
          terms: <Link to="/terminos" className={linkClass} />,
          privacy: <Link to="/privacidad" className={linkClass} />,
        }}
      />
    </p>
  );
}
