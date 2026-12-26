import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { Button, Container, Panel, Spinner } from '@relax/ui';
import { OnboardingWizard } from './components/onboarding/OnboardingWizard';
import { AppShell } from './components/shell/AppShell';
import { AuthGateScreen } from './components/startup/AuthGateScreen';
import { SplashScreen } from './components/startup/SplashScreen';
import { HomePage } from './pages/HomePage';
import { useStartupStore } from './store/useStartupStore';

const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const SearchPage = lazy(() =>
  import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })),
);
const LibraryPage = lazy(() =>
  import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })),
);
const AlbumPage = lazy(() =>
  import('./pages/AlbumPage').then((m) => ({ default: m.AlbumPage })),
);
const ArtistPage = lazy(() =>
  import('./pages/ArtistPage').then((m) => ({ default: m.ArtistPage })),
);
const PlaylistPage = lazy(() =>
  import('./pages/PlaylistPage').then((m) => ({ default: m.PlaylistPage })),
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const PodcastsPage = lazy(() =>
  import('./pages/PodcastsPage').then((m) => ({ default: m.PodcastsPage })),
);
const AudiobooksPage = lazy(() =>
  import('./pages/AudiobooksPage').then((m) => ({ default: m.AudiobooksPage })),
);
const DownloadsPage = lazy(() =>
  import('./pages/DownloadsPage').then((m) => ({ default: m.DownloadsPage })),
);
const SocialPage = lazy(() =>
  import('./pages/SocialPage').then((m) => ({ default: m.SocialPage })),
);
const ConnectPage = lazy(() =>
  import('./pages/ConnectPage').then((m) => ({ default: m.ConnectPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteLoadingFallback() {
  return (
    <Container className="py-12 flex items-center justify-center">
      <Spinner size="md" label="Loading view..." />
    </Container>
  );
}

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Container>
      <Panel className="max-w-md mx-auto space-y-3 mt-10">
        <h1 className="text-xl font-semibold text-relax-text">Page Not Found</h1>
        <p className="text-sm text-relax-text-secondary">The requested route does not exist in RELAX.</p>
        <Button variant="primary" size="sm" onClick={() => navigate('/')}>
          Return Home
        </Button>
      </Panel>
    </Container>
  );
}

export function App() {
  const { state: startupState, error: startupError, splashVisible, runStartup, retryStartup } =
    useStartupStore();

  useEffect(() => {
    if (import.meta.env.MODE !== 'test') {
      void runStartup();
    }
  }, [runStartup]);

  if (splashVisible || startupState === 'INITIALIZING' || startupState === 'RESTORING_SESSION') {
    return <SplashScreen />;
  }

  if (startupState === 'AUTHENTICATION_REQUIRED') {
    return <AuthGateScreen />;
  }

  if (
    startupState === 'LOADING_PROFILE' ||
    startupState === 'LOADING_PREFERENCES' ||
    startupState === 'ONBOARDING_REQUIRED' ||
    startupState === 'PREPARING_HOME'
  ) {
    return <OnboardingWizard />;
  }

  if (startupState === 'RECOVERY_REQUIRED') {
    return (
      <div className="min-h-screen w-full bg-[#000000] text-white flex items-center justify-center px-4">
        <Panel className="max-w-md w-full space-y-4 rounded-2xl border-white/[0.12]">
          <h1 className="text-lg font-semibold">Startup Recovery</h1>
          <p className="text-xs text-relax-text-secondary">
            {startupError ?? 'Unable to complete startup initialization.'}
          </p>
          <Button variant="primary" size="sm" className="rounded-full" onClick={() => void retryStartup()}>
            Retry
          </Button>
        </Panel>
      </div>
    );
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/library/:section" element={<LibraryPage />} />
          <Route path="/album/:id" element={<AlbumPage />} />
          <Route path="/artist/:id" element={<ArtistPage />} />
          <Route path="/playlist/:id" element={<PlaylistPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/podcasts" element={<PodcastsPage />} />
          <Route path="/audiobooks" element={<AudiobooksPage />} />
          <Route path="/downloads" element={<DownloadsPage />} />
          <Route path="/social" element={<SocialPage />} />
          <Route path="/connect" element={<ConnectPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
