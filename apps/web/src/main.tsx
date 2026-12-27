import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { useAppShellStore } from './store/useAppShellStore';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Never force-reload while music is playing; surface an update banner instead
      useAppShellStore.getState().setUpdateAvailable(true);
    });

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        void registration.update();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update();
          }
        });
        window.setInterval(() => {
          void registration.update();
        }, 5 * 60 * 1000);
      })
      .catch(() => {});
  });
}

class AppRecovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="min-h-screen bg-black text-white grid place-content-center gap-4 p-6">
        <h1>RELAX couldn’t open this screen</h1>
        <button className="rounded-full bg-white text-black p-3" onClick={() => window.location.replace('/')}>
          Reload Home
        </button>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppRecovery>
        <App />
      </AppRecovery>
    </BrowserRouter>
  </StrictMode>
);
