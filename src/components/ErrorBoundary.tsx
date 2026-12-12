import { Component, ErrorInfo, ReactNode } from 'react';
import { reportClientError } from '../utils/errorReporter';
import { isStaleModuleRuntimeError, tryGuardedPageReload } from '../utils/lazyWithRetry';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    isChunkError: false,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected application error',
      isChunkError: isStaleModuleRuntimeError(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isStaleModuleRuntimeError(error) && tryGuardedPageReload()) {
      return;
    }
    reportClientError('react_boundary', error, info.componentStack ?? undefined);
    if (!import.meta.env.PROD) {
      console.error('App ErrorBoundary caught:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      const displayMessage =
        import.meta.env.PROD || this.state.isChunkError
          ? 'حدث انقطاع مؤقت أثناء تحميل أحد أقسام التطبيق. اضغط "إعادة المحاولة" أو "إعادة التحميل" للمتابعة. / A temporary connection hiccup interrupted loading a module. Tap Retry or Reload to continue.'
          : this.state.message;
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dm-canvas p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white dm-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              حدث خطأ غير متوقع / Something went wrong
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-words leading-relaxed">
              {displayMessage}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  this.setState({ hasError: false, message: '', isChunkError: false })
                }
                className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
              >
                إعادة المحاولة / Retry
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
              >
                إعادة التحميل / Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
