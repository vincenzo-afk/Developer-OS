import { Component, type ReactNode } from "react";

type State = { error: Error | null };

export default class ErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>The desktop crashed</h1>
        <pre>{this.state.error.message}</pre>
        <div>
          <button className="button" onClick={() => window.location.reload()}>
            Restart
          </button>
        </div>
      </main>
    );
  }
}
