import React, { type ReactNode } from 'react';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import { Alert, Button, Result, Space, Typography } from 'antd';
import { reportAppError } from '../../../utils/errorMonitoring';
import { tr } from '../../../i18n/format';

type StoryMapErrorBoundaryProps = {
  children: ReactNode;
  onRetry?: () => void;
};

type StoryMapErrorBoundaryState = {
  hasError: boolean;
  errorMessage?: string;
};

export class StoryMapErrorBoundary extends React.Component<
  StoryMapErrorBoundaryProps,
  StoryMapErrorBoundaryState
> {
  state: StoryMapErrorBoundaryState = {
    hasError: false,
    errorMessage: undefined,
  };

  static getDerivedStateFromError(error: Error): StoryMapErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected Story Map error.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    reportAppError(error, {
      area: 'storymap.error-boundary',
      message: 'Story Map render failed inside the local boundary.',
      details: {
        componentStack: errorInfo.componentStack,
      },
    });
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: undefined });
    this.props.onRetry?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Result
        status="warning"
        icon={<BugitoFigure pose="sorpresa" size={140} />}
        title={tr('planning.storymap.renderFailedTitle')}
        subTitle={tr('planning.storymap.renderFailedBody')}
        extra={
          <Space>
            <Button type="primary" onClick={this.handleRetry}>
              {tr('planning.storymap.retry')}
            </Button>
          </Space>
        }
      >
        <div className="mx-auto max-w-2xl">
          <Alert
            type="warning"
            showIcon
            title={tr('planning.storymap.technicalDetail')}
            description={
              <Typography.Text code>{this.state.errorMessage || 'Unknown error'}</Typography.Text>
            }
          />
        </div>
      </Result>
    );
  }
}
