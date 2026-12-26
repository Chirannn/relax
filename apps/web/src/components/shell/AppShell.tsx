import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Clock,
  Compass,
  Disc3,
  Download,
  FolderOpen,
  Heart,
  Home,
  Library,
  ListMusic,
  Menu,
  Mic2,
  MonitorSpeaker,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react';
import {
  Badge,
  Divider,
  IconButton,
  MobileNavigation,
  NavigationDrawer,
  SearchInput,
  SidebarItem,
  TopNavigation,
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
] as const;

export function AppShell() {
  useKeyboardShortcuts();
  useMediaSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [quickSearch, setQuickSearch] = useState('');

  const {
    sidebarCollapsed,
    mobileDrawerOpen,
    backendHealth,
    toggleSidebar,
    setMobileDrawerOpen,
    setBackendHealth,
  } = useAppShellStore();
  const { status: authStatus, user: authUser, restoreSession } = useAuthStore();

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
    <div className="h-screen w-full overflow-hidden bg-relax-bg text-relax-text flex flex-col">
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Persistent Sidebar */}
        <aside
          aria-label="Primary sidebar"
          className={`hidden md:flex flex-col border-r border-relax-border bg-relax-bg shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-60'
          }`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-relax-border">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="flex items-center gap-2.5 text-left relax-focus-ring"
              >
                <Disc3 className="h-5 w-5 text-relax-text" aria-hidden="true" />
                <span className="font-semibold tracking-tight text-base">RELAX</span>
              </button>
            )}
            <IconButton
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              size="sm"
              onClick={toggleSidebar}
              icon={
                sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )
              }
            />
          </div>

          <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-3 space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <SidebarItem
                  key={item.path}
                  label={item.label}
                  icon={<Icon className="h-4 w-4" />}
                  active={isNavActive(item.path)}
                  collapsed={sidebarCollapsed}
                  onClick={() => navigate(item.path)}
                />
              );
            })}

            <Divider className="my-3" />

            {!sidebarCollapsed && (
              <p className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-relax-text-muted">
                Library
              </p>
            )}

            {LIBRARY_SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <SidebarItem
                  key={item.path}
                  label={item.label}
                  icon={<Icon className="h-4 w-4" />}
                  active={location.pathname === item.path}
                  collapsed={sidebarCollapsed}
                  onClick={() => navigate(item.path)}
                />
              );
            })}
          </nav>

          <div className="border-t border-relax-border py-2">
            <SidebarItem
              label="RELAX Connect"
              icon={<MonitorSpeaker className="h-4 w-4" />}
              active={location.pathname.startsWith('/connect')}
              collapsed={sidebarCollapsed}
              onClick={() => navigate('/connect')}
            />
            <SidebarItem
              label="Friends & Rooms"
              icon={<Users className="h-4 w-4" />}
              active={location.pathname.startsWith('/social')}
              collapsed={sidebarCollapsed}
              onClick={() => navigate('/social')}
            />
            <SidebarItem
              label="Settings"
              icon={<Settings className="h-4 w-4" />}
              active={location.pathname.startsWith('/settings')}
              collapsed={sidebarCollapsed}
              onClick={() => navigate('/settings')}
            />
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <TopNavigation
            left={
              <div className="flex items-center gap-2">
                <IconButton
                  aria-label="Open navigation menu"
                  size="sm"
                  className="md:hidden"
                  onClick={() => setMobileDrawerOpen(true)}
                  icon={<Menu className="h-5 w-5" />}
                />
                <span className="md:hidden font-semibold tracking-tight text-base">RELAX</span>
              </div>
            }
            center={
              <form onSubmit={handleQuickSearchSubmit} className="w-full">
                <SearchInput
                  value={quickSearch}
                  onValueChange={setQuickSearch}
                  placeholder="Search songs, albums, artists, playlists..."
                  aria-label="Quick search"
                />
              </form>
            }
            right={
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="hidden sm:inline-flex">
                  {backendHealth ? `API: ${backendHealth.status.toUpperCase()}` : 'API: Offline'}
                </Badge>
                <button
                  type="button"
                  onClick={() => navigate(authStatus === 'authenticated' ? '/settings' : '/auth')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-relax-border bg-relax-surface px-2.5 py-1 text-xs font-medium text-relax-text hover:bg-relax-hover transition-colors"
                  aria-label={authStatus === 'authenticated' ? 'Account settings' : 'Sign In'}
                >
                  <User className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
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
            }
          />

          <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
            <ErrorBoundary>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>

      {/* Persistent Player Shell */}
      <PlayerBar />

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden shrink-0">
        <MobileNavigation
          items={PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return {
              id: item.path,
              label: item.label,
              icon: <Icon className="h-5 w-5" />,
              active: isNavActive(item.path),
              onClick: () => navigate(item.path),
            };
          })}
        />
      </div>

      {/* Mobile / Tablet Navigation Drawer */}
      <NavigationDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        title="RELAX"
      >
        {[...PRIMARY_NAV, ...LIBRARY_SHORTCUTS, { path: '/settings', label: 'Settings', icon: Settings }].map(
          (item) => {
            const Icon = item.icon;
            return (
              <SidebarItem
                key={item.path}
                label={item.label}
                icon={<Icon className="h-4 w-4" />}
                active={location.pathname === item.path}
                onClick={() => {
                  navigate(item.path);
                  setMobileDrawerOpen(false);
                }}
              />
            );
          }
        )}
      </NavigationDrawer>

      <YouTubeAudioHost />
      <FullPlayerModal />
      <QueueDrawer />
      <LyricsDrawerAndModal />
    </div>
  );
}
