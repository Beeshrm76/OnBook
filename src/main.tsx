import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/themes.css';
import './styles/app.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: '#EFEAE1',
            color: '#2D2722',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 460,
              background: '#FCF9F3',
              border: '1px solid #DFD5C5',
              borderRadius: 14,
              padding: 22,
            }}
          >
            <h2 style={{ margin: '0 0 8px' }}>OnBook ran into a display error</h2>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#685E54' }}>
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                border: 'none',
                background: '#A65D3B',
                color: '#fff',
                borderRadius: 8,
                padding: '9px 14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload Reader
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
