import React, { type ReactNode } from 'react';
import { Alert, Button, Result, Space, Typography } from 'antd';
import { BugitoFigure } from './bugito/BugitoFigure';
import { reportAppError } from '../utils/errorMonitoring';
import { tr } from '../i18n/format';

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
  errorMessage?: string;
};

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: undefined,
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected application error.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    reportAppError(error, {
      area: 'app.error-boundary',
      message: 'A rendering error escaped to the global application boundary.',
      details: {
        componentStack: errorInfo.componentStack,
      },
    });
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
        <div className="w-full max-w-3xl">
          <Result
            status="error"
            icon={<BugitoFigure pose="sorpresa" size={160} />}
            title={tr('admin.errorBoundary.title')}
            subTitle={tr('admin.errorBoundary.description')}
            extra={
              <Space>
                <Button type="primary" onClick={this.handleReload}>
                  {tr('admin.errorBoundary.reload')}
                </Button>
              </Space>
            }
          >
            <Alert
              type="error"
              showIcon
              title={tr('admin.errorBoundary.detail')}
              description={
                <Typography.Text code>
                  {this.state.errorMessage || 'Unexpected application error.'}
                </Typography.Text>
              }
            />
          </Result>
        </div>
      </div>
    );
  }
}
