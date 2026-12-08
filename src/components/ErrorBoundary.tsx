import { Component, ErrorInfo, ReactNode } from 'react';
import { reportClientError } from '../utils/errorReporter';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError('react_boundary', error, info.componentStack ?? undefined);
    if (!import.meta.env.PROD) {
      console.error('App ErrorBoundary caught:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      const displayMessage = import.meta.env.PROD
        ? 'نعتذر عن هذا الخلل المؤقت. يمكنك إعادة تحميل الصفحة للمتابعة بأمان. / A temporary error occurred. Please reload to continue safely.'
        : this.state.message;
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dm-canvas p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white dm-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              حدث خطأ غير متوقع / Something went wrong
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
              {displayMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
            >
              إعادة التحميل / Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
