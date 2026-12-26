import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Panel } from '@relax/ui';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured by boundary state for clean UI recovery.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 flex items-center justify-center min-h-[300px]">
          <Panel className="max-w-md w-full space-y-4">
            <h2 className="text-base font-semibold text-relax-text">Something went wrong</h2>
            <p className="text-sm text-relax-text-secondary">{this.state.message}</p>
            <Button variant="outline" size="sm" onClick={() => this.setState({ hasError: false, message: '' })}>
              Retry
            </Button>
          </Panel>
        </div>
      );
    }
    return this.props.children;
  }
}
