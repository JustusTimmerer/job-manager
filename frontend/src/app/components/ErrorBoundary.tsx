import { Component, type ErrorInfo, type ReactNode } from 'react';

import { errorMessage } from '../../shared/logic/errors';
import styles from './ErrorBoundary.module.css';

interface ErrorBoundaryProps {
  children: ReactNode;
}

// A flag of its own, because any value can be thrown, null included.
type ErrorBoundaryState =
  { failed: false } | { failed: true; failure: unknown };

// React offers error boundaries only as class components.
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(failure: unknown): ErrorBoundaryState {
    return { failed: true, failure };
  }

  componentDidCatch(failure: unknown, info: ErrorInfo) {
    console.error(failure, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className={styles.failure} role="alert">
        <h1>Job Manager stopped showing this view</h1>
        <p>{errorMessage(this.state.failure)}</p>
        <button
          type="button"
          className={styles.reload}
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </main>
    );
  }
}
