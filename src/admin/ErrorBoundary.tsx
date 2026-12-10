import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || '予期しないエラーが発生しました',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#09090b] p-6 text-zinc-100">
          <div className="w-full max-w-lg border border-red-800/70 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-red-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="text-base font-bold tracking-wide">
                エラーが発生しました
              </h1>
            </div>
            <pre className="mt-3 max-h-48 overflow-auto border border-zinc-800 bg-black/70 p-3 font-mono text-xs text-zinc-300 whitespace-pre-wrap break-all">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex cursor-pointer items-center gap-2 border border-amber-500/60 bg-amber-950/50 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-900/70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              再読み込み
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
