import { App as AntdApp } from 'antd';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ExploratoryNavigationGuardProvider } from './modules/test-runs/components/ExploratoryNavigationGuard';
import App from './App.tsx';
import './index.css';
import './i18n/i18n';
import { LanguageProvider } from './i18n/LanguageProvider';
import { queryClient } from './config/query';
import { AuthSessionProvider } from './modules/auth/context/AuthSessionProvider';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { attachGlobalErrorHandlers } from './utils/errorMonitoring';

attachGlobalErrorHandlers();

const router = createBrowserRouter([{
  path: '*',
  element: <ExploratoryNavigationGuardProvider><App /></ExploratoryNavigationGuardProvider>,
}]);

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <AntdApp>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthSessionProvider>
            <RouterProvider router={router} />
          </AuthSessionProvider>
        </QueryClientProvider>
      </AppErrorBoundary>
    </AntdApp>
  </LanguageProvider>,
);
