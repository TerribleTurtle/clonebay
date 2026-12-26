import { Component, type ErrorInfo, type ReactNode } from 'react';
import { usePathname } from '../lib/navigation';
import { logger } from '../utils/logger';
import { SystemErrorUI } from './SystemErrorUI';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryInnerProps extends AppErrorBoundaryProps {
  resetKey: string;
}

interface AppErrorBoundaryState {
  error: (Error & { digest?: string }) | null;
  prevResetKey: string;
}

class AppErrorBoundaryInner extends Component<AppErrorBoundaryInnerProps, AppErrorBoundaryState> {
  public override state: AppErrorBoundaryState = {
    error: null,
    prevResetKey: this.props.resetKey,
  };

  public static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return { error };
  }

  public static getDerivedStateFromProps(
    props: AppErrorBoundaryInnerProps,
    state: AppErrorBoundaryState
  ): Partial<AppErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return {
        prevResetKey: props.resetKey,
        ...(state.error !== null ? { error: null } : {}),
      };
    }
    return null;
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

export function AppErrorBoundary({ children }: AppErrorBoundaryProps) {
  const pathname = usePathname();
  return <AppErrorBoundaryInner resetKey={pathname}>{children}</AppErrorBoundaryInner>;
}
