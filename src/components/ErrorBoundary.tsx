import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#222222]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#595959] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold cursor-pointer"
            >
              Reload Afro Digitals
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
