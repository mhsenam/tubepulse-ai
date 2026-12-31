import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-[#06060A] text-zinc-100 flex items-center justify-center p-6">
          <div className="glass-panel rounded-2xl p-6 max-w-md text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-[#FF2E54] mx-auto" />
            <h2 className="text-sm font-bold text-white">TubePulse AI recovered from a UI error</h2>
            <p className="text-xs text-zinc-400 font-mono-num">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#6366F1] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Reload Interface
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
