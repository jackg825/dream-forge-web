'use client';

import { Component, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslations } from 'next-intl';

interface Props {
  children: ReactNode;
  fallbackMessage?: string;
  urlExpiredMessage?: string;
  loadErrorMessage?: string;
  retryLabel?: string;
  onRetry?: () => void | Promise<void>;
}

interface State {
  hasError: boolean;
  retrying: boolean;
  error: Error | null;
}

/**
 * Error Boundary for ModelViewer component
 * Catches Three.js loading errors (expired URLs, network failures, etc.)
 * and displays a friendly error message instead of crashing the page.
 */
export class ModelViewerErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, retrying: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, retrying: false };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ModelViewer Error:', error, errorInfo);
  }

  handleRetry = async () => {
    if (this.state.retrying) return;
    this.setState({ retrying: true });
    try {
      await this.props.onRetry?.();
      this.setState({ hasError: false, error: null, retrying: false });
    } catch (error) {
      console.error('Model retry failed:', error);
      this.setState({ retrying: false });
    }
  };

  render() {
    if (this.state.hasError) {
      const isExpiredUrl = this.state.error?.message?.includes('Failed to fetch') ||
                          this.state.error?.message?.includes('Could not load');

      const {
        fallbackMessage = 'Could not load 3D model',
        urlExpiredMessage = 'Model link has expired, please refresh the page',
        loadErrorMessage = 'An error occurred while loading, please try again later',
        retryLabel = 'Retry',
      } = this.props;

      return (
        <div className="w-full h-full rounded-lg overflow-auto bg-muted/30 flex items-center justify-center border border-border/50">
          <div className="text-center p-6 max-w-sm">
            <div className="bg-destructive/10 p-3 rounded-full inline-block mb-4">
              <AlertCircle className="h-8 w-8 text-destructive" />
            </div>
            <p className="font-medium mb-2">
              {fallbackMessage}
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              {isExpiredUrl ? urlExpiredMessage : loadErrorMessage}
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={this.state.retrying}
              aria-busy={this.state.retrying}
              onClick={this.handleRetry}
            >
              <RefreshCw className={this.state.retrying ? "size-4 animate-spin" : "size-4"} />
              {retryLabel}
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Wrapper component that provides i18n translations to the error boundary.
 * Use this instead of ModelViewerErrorBoundary for automatic translation support.
 */
export function TranslatedModelViewerErrorBoundary({
  children,
  onRetry,
}: {
  children: ReactNode;
  onRetry?: () => void | Promise<void>;
}) {
  const t = useTranslations('viewer.errorBoundary');

  return (
    <ModelViewerErrorBoundary
      fallbackMessage={t('cannotLoadModel')}
      urlExpiredMessage={t('urlExpired')}
      loadErrorMessage={t('loadError')}
      retryLabel={t('retry')}
      onRetry={onRetry}
    >
      {children}
    </ModelViewerErrorBoundary>
  );
}
