import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Copy,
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
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import {
  Button,
  IconButton,
  Modal,
  SearchInput,
} from '@relax/ui';
import { catalogService } from '../../services/catalogService';
import { refreshActiveRoute } from '../../services/refreshManager';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useMediaSession } from '../../hooks/useMediaSession';
import { useAppShellStore } from '../../store/useAppShellStore';
import { useAuthStore } from '../../store/useAuthStore';
import { hasChosenGuestSession } from '../../store/useStartupStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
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

const SOURCE_FILTERS = [
  { id: 'all', label: 'All Sources' },
  { id: 'local', label: 'Local Only' },
  { id: 'online', label: 'Online Only' },
] as const;

export function AppShell() {
  useKeyboardShortcuts();
  useMediaSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [quickSearch, setQuickSearch] = useState('');
  const [logoMenuOpen, setLogoMenuOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [pullOffset, setPullOffset] = useState(0);
  const pullStartYRef = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const [installPrompt, setInstallPrompt] = useState<(Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null>(null);
  const logoMenuRef = useRef<HTMLDivElement | null>(null);
  const isStandalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  const {
    backendHealth,
    setBackendHealth,
    updateAvailable,
    sourceFilter,
    setSourceFilter,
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
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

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

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // Ignore user-cancelled or unsupported prompt errors
    } finally {
      setInstallPrompt(null);
      setDownloadModalOpen(false);
      setLogoMenuOpen(false);
    }
  };

  const handleCopyAppLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : '';
    if (!url) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setLinkCopied(false);
    }
  };

  const isNavActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname === path;

  return (
    <div className="relax-scattered-shell relative h-screen w-full overflow-hidden bg-relax-bg text-relax-text flex flex-col">
      <ScatteredBackdrop />

      {/* Top Search & Sign-In Header (Flexbox for Mobile & Desktop) */}
      <header className="relax-brushed-bar relative z-20 shrink-0 border-b border-white/[0.09] bg-[#070707]/90 backdrop-blur-xl px-3 sm:px-6 py-2.5">
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
          <div ref={logoMenuRef} className="relative order-1 shrink-0">
            <button
              type="button"
              onClick={() => setLogoMenuOpen((prev) => !prev)}
              aria-label="Toggle RELAX menu"
              aria-expanded={logoMenuOpen}
              aria-haspopup="menu"
              className="group flex items-center gap-2.5 rounded-full border border-white/[0.12] bg-gradient-to-b from-white/[0.06] to-white/[0.02] pl-1.5 pr-3 py-1 text-left hover:border-white/25 hover:from-white/[0.1] hover:to-white/[0.04] transition-all relax-focus-ring shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_16px_rgba(0,0,0,0.6)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-black shadow-[0_0_14px_rgba(255,255,255,0.22)] transition-transform duration-300 group-hover:rotate-45">
                <Disc3 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-bold tracking-[0.16em] text-xs text-white">RELAX</span>
              {sourceFilter !== 'all' && (
                <span className="hidden sm:inline-flex items-center rounded-full border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider text-white/90">
                  {sourceFilter}
                </span>
              )}
              <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
              <ChevronDown
                className={`h-3.5 w-3.5 text-relax-text-secondary transition-transform duration-200 ${
                  logoMenuOpen ? 'rotate-180 text-white' : ''
                }`}
              />
            </button>

            {logoMenuOpen && (
              <nav
                role="menu"
                aria-label="RELAX shortcuts"
                className="relax-brushed-bar absolute left-0 top-full mt-2 w-60 rounded-xl border border-white/[0.12] bg-[#0e0e0e]/95 backdrop-blur-md p-1.5 shadow-2xl z-50 max-h-[75vh] overflow-y-auto"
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

                <div className="my-1.5 border-t border-relax-border pt-1.5">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-relax-text-muted">
                    Search Source
                  </div>
                  <div className="space-y-0.5" role="group" aria-label="Search Source">
                    {SOURCE_FILTERS.map((src) => {
                      const active = sourceFilter === src.id;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setSourceFilter(src.id);
                            setLogoMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-xs transition-colors ${
                            active
                              ? 'bg-relax-text text-relax-bg font-medium'
                              : 'text-relax-text-secondary hover:text-relax-text hover:bg-relax-hover'
                          }`}
                        >
                          <span>{src.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {installPrompt && (
                  <div className="my-1.5 border-t border-relax-border pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        await installPrompt.prompt();
                        await installPrompt.userChoice;
                        setInstallPrompt(null);
                        setLogoMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 rounded-lg bg-white text-black px-3 py-2 text-xs font-semibold hover:bg-[#e5e5e5] transition-colors"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span>Install RELAX App</span>
                    </button>
                  </div>
                )}
              </nav>
            )}
          </div>

          <form
            onSubmit={handleQuickSearchSubmit}
            className="order-3 md:order-2 relative w-full md:flex-1 md:max-w-xl"
          >
            <SearchInput
              value={quickSearch}
              onValueChange={setQuickSearch}
              placeholder="Search songs, albums, artists, playlists..."
              aria-label="Quick search"
              className="pr-16"
            />
            {quickSearch.length === 0 && (
              <kbd
                aria-hidden="true"
                className="pointer-events-none hidden lg:inline-flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono text-relax-text-muted absolute right-3 top-1/2 -translate-y-1/2"
              >
                Ctrl K
              </kbd>
            )}
          </form>

          <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
            <div
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-relax-text-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              title={backendHealth ? `API: ${backendHealth.status.toUpperCase()}` : 'API: Offline'}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendHealth ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]' : 'bg-[#525252]'
                }`}
                aria-hidden="true"
              />
              <span>{backendHealth ? `API: ${backendHealth.status.toUpperCase()}` : 'API: Offline'}</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              aria-label="Download RELAX app"
              title="Download / Install RELAX App"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-relax-text hover:bg-white/[0.1] hover:border-white/25 transition-all relax-focus-ring shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Install</span>
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  authStatus === 'authenticated' || hasChosenGuestSession() ? '/settings' : '/auth',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all relax-focus-ring border border-white/[0.14] bg-white/[0.06] text-white hover:bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              aria-label={
                authStatus === 'authenticated'
                  ? 'Account settings'
                  : hasChosenGuestSession()
                    ? 'Guest account'
                    : 'Sign In'
              }
            >
              {authStatus === 'authenticated' && authUser?.artworkUrl ? (
                <img
                  src={authUser.artworkUrl}
                  alt=""
                  className="h-4 w-4 rounded-full object-cover"
                />
              ) : (
                <User className="h-3.5 w-3.5" />
              )}
              <span>
                {authStatus === 'authenticated' && authUser
                  ? authUser.displayName
                  : hasChosenGuestSession()
                    ? 'Guest'
                    : 'Sign In'}
              </span>
            </button>
            <IconButton
              aria-label="Settings"
              size="sm"
              className="rounded-full border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.1] hover:border-white/25"
              onClick={() => navigate('/settings')}
              icon={<Settings className="h-4 w-4" />}
            />
          </div>
        </div>
      </header>

      {/* Main Scrollable Content with Smart Pull-to-Refresh */}
      <main
        ref={mainRef}
        onTouchStart={(e) => {
          if (mainRef.current && mainRef.current.scrollTop <= 0 && e.touches.length === 1) {
            pullStartYRef.current = e.touches[0].clientY;
          } else {
            pullStartYRef.current = null;
          }
        }}
        onTouchMove={(e) => {
          if (pullStartYRef.current === null || pullRefreshing) return;
          const delta = e.touches[0].clientY - pullStartYRef.current;
          if (delta > 0 && mainRef.current && mainRef.current.scrollTop <= 0) {
            setPullOffset(Math.min(72, Math.round(delta * 0.45)));
          }
        }}
        onTouchEnd={() => {
          if (pullStartYRef.current !== null && pullOffset >= 52 && !pullRefreshing) {
            setPullRefreshing(true);
            void refreshActiveRoute(location.pathname).finally(() => {
              setPullRefreshing(false);
              setPullOffset(0);
            });
          } else {
            setPullOffset(0);
          }
          pullStartYRef.current = null;
        }}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-5 sm:px-6 lg:px-8"
      >
        {(pullOffset > 12 || pullRefreshing) && (
          <div className="mb-3 flex justify-center">
            <span className="rounded-full border border-white/15 bg-black/80 px-3 py-1 text-[11px] font-mono text-white">
              {pullRefreshing ? 'Refreshing content...' : 'Release to refresh'}
            </span>
          </div>
        )}
        {updateAvailable && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#121212] px-4 py-2.5 text-xs">
            <span className="text-relax-text-secondary">
              A new version of RELAX is ready. Updating will save your current playback position.
            </span>
            <Button
              variant="primary"
              size="sm"
              className="rounded-full shrink-0"
              onClick={() => {
                usePlayerShellStore.getState().persistSnapshotNow();
                window.location.reload();
              }}
            >
              Update Now
            </Button>
          </div>
        )}
        <ErrorBoundary>
          <div key={location.pathname} className="relax-page-enter">
            <Outlet />
          </div>
        </ErrorBoundary>
      </main>

      {/* Bottom Navigation Dock */}
      <div className="relax-brushed-bar relative z-20 shrink-0 border-t border-white/[0.09] bg-relax-bg-secondary/95 backdrop-blur-md">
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

      <Modal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        title="Download RELAX App"
        className="rounded-2xl border-white/[0.12] bg-[#0e0e0e]"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black">
              <Smartphone className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">Install on Mobile & Desktop</p>
              <p className="text-xs text-relax-text-secondary leading-relaxed">
                Install RELAX as a standalone monochrome app with offline shell caching and full-screen playback.
              </p>
            </div>
          </div>

          {isStandalone ? (
            <div className="rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 py-3 text-xs font-medium text-white">
              RELAX is already installed on this device.
            </div>
          ) : installPrompt ? (
            <Button
              variant="primary"
              className="w-full rounded-full"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void handleInstallApp()}
            >
              Install RELAX Now
            </Button>
          ) : (
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/40 p-3.5 text-xs text-relax-text-secondary">
              <p className="font-semibold text-white">Quick Install Steps</p>
              <p>
                <span className="text-white font-medium">Android / Desktop (Chrome, Edge):</span> Open the browser menu (<span className="font-mono text-white">⋮</span>) and tap <span className="text-white">Install app</span> or <span className="text-white">Add to Home screen</span>.
              </p>
              <p>
                <span className="text-white font-medium">iPhone / iPad (Safari):</span> Tap <span className="text-white">Share</span> and choose <span className="text-white">Add to Home Screen</span>.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2">
            <span className="truncate text-xs font-mono text-relax-text-muted">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full shrink-0"
              leftIcon={linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void handleCopyAppLink()}
            >
              {linkCopied ? 'Copied' : 'Copy Link'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
