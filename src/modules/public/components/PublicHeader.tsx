import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, Drawer } from 'antd';
import { MenuOutlined } from '@ant-design/icons';
import { qaBrand } from '../../../theme/palette';
import { BrandMark } from './BrandMark';

export type PublicNavItem = { label: string; href: string };

export type PublicHeaderProps =
  | {
      variant?: 'full';
      navItems: readonly PublicNavItem[];
      onLogin: () => void;
      onSignup: () => void;
      headerAction?: never;
    }
  | {
      variant: 'minimal';
      navItems?: readonly PublicNavItem[];
      onLogin?: () => void;
      onSignup?: () => void;
      headerAction?: ReactNode;
    };

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent';

function BrandLink() {
  return (
    <Link
      to="/"
      className={`flex items-center gap-3 rounded-md text-qa-text no-underline ${focusRing}`}
    >
      <BrandMark />
      <span className="qa-display text-[1.125rem]">{qaBrand.name}</span>
    </Link>
  );
}

const headerShell = 'sticky top-0 z-30 border-b border-qa-border bg-white';
const headerInner =
  'mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8';

type FullHeaderProps = {
  navItems: readonly PublicNavItem[];
  onLogin: () => void;
  onSignup: () => void;
};

export function PublicHeader(props: PublicHeaderProps) {
  if (props.variant === 'minimal') {
    return (
      <header className={headerShell}>
        <div className={headerInner}>
          <BrandLink />
          {props.headerAction ? (
            <div className="flex items-center gap-2">{props.headerAction}</div>
          ) : null}
        </div>
      </header>
    );
  }
  return <FullHeader navItems={props.navItems} onLogin={props.onLogin} onSignup={props.onSignup} />;
}

function FullHeader({ navItems, onLogin, onSignup }: FullHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleLogin = () => {
    setIsMenuOpen(false);
    onLogin();
  };
  const handleSignup = () => {
    setIsMenuOpen(false);
    onSignup();
  };

  return (
    <header className={headerShell}>
      <div className={headerInner}>
        <BrandLink />

        <div className="hidden items-center gap-8 lg:flex">
          <nav aria-label="Principal" className="flex items-center gap-7">
            {navItems.map(item => (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-sm py-2 text-base font-medium text-qa-text no-underline underline-offset-4 transition-colors hover:text-qa-primary hover:underline focus-visible:text-qa-primary focus-visible:underline ${focusRing}`}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button type="text" onClick={onLogin}>
              Iniciar sesión
            </Button>
            <Button type="primary" onClick={onSignup}>
              Probar gratis
            </Button>
          </div>
        </div>

        <button
          type="button"
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen(true)}
          className={`-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-md border-0 bg-transparent text-xl text-qa-text hover:bg-qa-bg lg:hidden ${focusRing}`}
        >
          <MenuOutlined />
        </button>
      </div>

      <Drawer
        title={qaBrand.name}
        placement="right"
        open={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        size="min(320px, 100vw)"
        rootClassName="qa-public font-public"
      >
        <nav aria-label="Menú principal" className="flex flex-col">
          {navItems.map(item => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setIsMenuOpen(false)}
              className={`flex min-h-12 items-center rounded-md border-b border-qa-border px-1 text-base font-medium text-qa-text no-underline hover:text-qa-primary ${focusRing}`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="mt-6 grid gap-3">
          <Button block size="large" onClick={handleLogin}>
            Iniciar sesión
          </Button>
          <Button block size="large" type="primary" onClick={handleSignup}>
            Probar gratis
          </Button>
        </div>
      </Drawer>
    </header>
  );
}
