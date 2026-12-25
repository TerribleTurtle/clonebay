import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logger } from '../utils/logger';
import { SystemErrorUI } from './SystemErrorUI';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: (Error & { digest?: string }) | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public override state: AppErrorBoundaryState = {
    error: null,
  };

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('Application Error:', { error, componentStack: errorInfo.componentStack });
  }

  private readonly handleReset = () => {
    this.setState({ error: null });
  };

  public override render() {
    if (this.state.error) {
      return <SystemErrorUI error={this.state.error} reset={this.handleReset} />;
    }
    return this.props.children;
  }
}
