import { useEffect, type ReactNode } from 'react';
import { ConfigProvider } from 'antd';
import '@fontsource-variable/archivo/wdth.css';
import { HuntCompanion } from '../bugHunt/HuntCompanion';
import { HuntFlight } from '../bugHunt/HuntFlight';
import { preloadPublicViews } from '../utils/preloadPublicViews';
import { PublicFooter } from './PublicFooter';
import { PublicHeader, type PublicHeaderProps } from './PublicHeader';

export const PUBLIC_CONTAINER = 'mx-auto w-full max-w-[1200px] px-5 sm:px-8';

const publicFontFamily = "'Archivo Variable', ui-sans-serif, system-ui, sans-serif";

export type PublicShellProps = PublicHeaderProps & { children: ReactNode };

export function PublicShell({ children, ...headerProps }: PublicShellProps) {
  useEffect(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(() => preloadPublicViews(), { timeout: 2000 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timerId = window.setTimeout(preloadPublicViews, 1200);
    return () => window.clearTimeout(timerId);
  }, []);

  return (
    <ConfigProvider
      theme={{
        token: {
          fontFamily: publicFontFamily,
          fontSize: 16,
          borderRadius: 10,
          controlHeight: 44,
          controlHeightLG: 48,
        },
        components: {
          Button: { fontWeight: 600, primaryShadow: 'none', defaultShadow: 'none' },
        },
      }}
    >
      <div className="qa-public flex min-h-dvh flex-col bg-white font-public text-qa-text antialiased">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-qa-primary focus:px-4 focus:py-3 focus:text-white focus:outline-2 focus:outline-offset-2 focus:outline-qa-accent"
        >
          Saltar al contenido
        </a>
        <PublicHeader {...headerProps} />
        <main id="contenido" className="flex-1">
          {children}
        </main>
        <PublicFooter />
        <HuntFlight />
        <HuntCompanion />
      </div>
    </ConfigProvider>
  );
}
