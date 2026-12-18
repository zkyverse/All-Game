import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan sistem.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#070b19] text-amber-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full royal-card rounded-2xl p-6 space-y-4">
            <h2 className="font-royal text-lg text-amber-400 font-bold">Gangguan Koneksi / Data</h2>
            <p className="text-sm text-slate-300 leading-relaxed break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="royal-gold-btn px-4 py-2 font-bold rounded-xl text-sm cursor-pointer"
            >
              Muat Ulang Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
