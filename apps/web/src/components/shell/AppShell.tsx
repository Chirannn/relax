import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  Clock,
  Compass,
  Disc3,
  Download,
  FolderOpen,
  Heart,
  Home,
  Library,
  ListMusic,
  Mic2,
  MonitorSpeaker,
  Radio,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react';
import {
  Badge,
  IconButton,
  SearchInput,
} from '@relax/ui';
import { catalogService } from '../../services/catalogService';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useMediaSession } from '../../hooks/useMediaSession';
import { useAppShellStore } from '../../store/useAppShellStore';
import { useAuthStore } from '../../store/useAuthStore';
import { ErrorBoundary } from './ErrorBoundary';
import { FullPlayerModal } from './FullPlayerModal';
import { LyricsDrawerAndModal } from '../lyrics/LyricsDrawerAndModal';
import { YouTubeAudioHost } from '../player/YouTubeAudioHost';
import { PlayerBar } from './PlayerBar';
import { QueueDrawer } from './QueueDrawer';
import { ScatteredBackdrop } from './ScatteredBackdrop';

const PRIMARY_NAV = [
  { path: '/', label: 'Home', icon: Home },
  { path: '/explore', label: 'Explore', icon: Compass },
  { path: '/search', label: 'Search', icon: Search },
  { path: '/library', label: 'Your Library', icon: Library },
] as const;

const LIBRARY_SHORTCUTS = [
  { path: '/library/liked', label: 'Liked Songs', icon: Heart },
  { path: '/library/recent', label: 'Recently Played', icon: Clock },
  { path: '/library/albums', label: 'Albums', icon: Disc3 },
  { path: '/library/artists', label: 'Artists', icon: Mic2 },
  { path: '/library/playlists', label: 'Playlists', icon: ListMusic },
  { path: '/library/local', label: 'Local Music', icon: FolderOpen },
  { path: '/podcasts', label: 'Podcasts', icon: Radio },
  { path: '/audiobooks', label: 'Audiobooks', icon: BookOpen },
  { path: '/downloads', label: 'Downloads', icon: Download },
  { path: '/connect', label: 'RELAX Connect', icon: MonitorSpeaker },
  { path: '/social', label: 'Friends & Rooms', icon: Users },
  { path: '/settings', label: 'Settings', icon: Settings },
] as const;

export function AppShell() {
  useKeyboardShortcuts();
  useMediaSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [quickSearch, setQuickSearch] = useState('');
  const [logoMenuOpen, setLogoMenuOpen] = useState(false);
  const logoMenuRef = useRef<HTMLDivElement | null>(null);

  const {
    backendHealth,
    setBackendHealth,
  } = useAppShellStore();
  const { status: authStatus, user: authUser, restoreSession } = useAuthStore();

  useEffect(() => {
    if (!logoMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (logoMenuRef.current && !logoMenuRef.current.contains(e.target as Node)) {
        setLogoMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLogoMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [logoMenuOpen]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    let active = true;
    catalogService
      .getBackendHealth()
      .then((health) => {
        if (active) setBackendHealth(health, null);
      })
      .catch((err: unknown) => {
        if (active) {
          setBackendHealth(null, err instanceof Error ? err.message : 'Backend offline');
        }
      });
    return () => {
      active = false;
    };
  }, [setBackendHealth]);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const isNavActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname === path;

  return (
    <div className="relax-scattered-shell relative h-screen w-full overflow-hidden bg-relax-bg text-relax-text flex flex-col">
      <ScatteredBackdrop />

      {/* Top Search & Sign-In Header (Flexbox for Mobile & Desktop) */}
      <header className="relative z-20 shrink-0 border-b border-relax-border bg-relax-bg/85 backdrop-blur-md px-3 sm:px-6 py-2.5">
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          <div ref={logoMenuRef} className="relative order-1 shrink-0">
            <button
              type="button"
              onClick={() => setLogoMenuOpen((prev) => !prev)}
              aria-label="Toggle RELAX menu"
              aria-expanded={logoMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-relax-hover transition-colors relax-focus-ring"
            >
              <Disc3 className="h-5 w-5 text-relax-text" aria-hidden="true" />
              <span className="font-semibold tracking-tight text-base">RELAX</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-relax-text-secondary transition-transform ${
                  logoMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {logoMenuOpen && (
              <nav
                role="menu"
                aria-label="RELAX shortcuts"
                className="absolute left-0 top-full mt-2 w-60 rounded-xl border border-relax-border bg-relax-bg-secondary/95 backdrop-blur-md p-1.5 shadow-2xl z-50 max-h-[75vh] overflow-y-auto"
              >
                {LIBRARY_SHORTCUTS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    location.pathname === item.path ||
                    location.pathname.startsWith(`${item.path}/`);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        navigate(item.path);
                        setLogoMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition-colors ${
                        active
                          ? 'bg-relax-text text-relax-bg font-medium'
                          : 'text-relax-text-secondary hover:text-relax-text hover:bg-relax-hover'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>

          <form
            onSubmit={handleQuickSearchSubmit}
            className="order-3 md:order-2 w-full md:flex-1 md:max-w-xl"
          >
            <SearchInput
              value={quickSearch}
              onValueChange={setQuickSearch}
              placeholder="Search songs, albums, artists, playlists..."
              aria-label="Quick search"
            />
          </form>

          <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
            <Badge variant="outline" className="hidden sm:inline-flex">
              {backendHealth ? `API: ${backendHealth.status.toUpperCase()}` : 'API: Offline'}
            </Badge>
            <button
              type="button"
              onClick={() => navigate(authStatus === 'authenticated' ? '/settings' : '/auth')}
              className="inline-flex items-center gap-1.5 rounded-md border border-relax-border bg-relax-surface px-3 py-1.5 text-xs font-medium text-relax-text hover:bg-relax-hover transition-colors"
              aria-label={authStatus === 'authenticated' ? 'Account settings' : 'Sign In'}
            >
              <User className="h-3.5 w-3.5" />
              <span>
                {authStatus === 'authenticated' && authUser ? authUser.displayName : 'Sign In'}
              </span>
            </button>
            <IconButton
              aria-label="Settings"
              size="sm"
              onClick={() => navigate('/settings')}
              icon={<Settings className="h-4 w-4" />}
            />
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-5 sm:px-6 lg:px-8">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      {/* Bottom Navigation Dock */}
      <div className="relative z-20 shrink-0 border-t border-relax-border bg-relax-bg-secondary/95 backdrop-blur-md">
        <nav
          aria-label="Main navigation"
          className="flex flex-wrap items-center justify-center sm:justify-between gap-2 px-3 py-1.5"
        >
          <div className="flex flex-1 flex-wrap items-center justify-center gap-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-relax-text text-relax-bg'
                      : 'text-relax-text-secondary hover:text-relax-text hover:bg-relax-hover'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Persistent Player Shell */}
      <PlayerBar />

      <YouTubeAudioHost />
      <FullPlayerModal />
      <QueueDrawer />
      <LyricsDrawerAndModal />
    </div>
  );
}
