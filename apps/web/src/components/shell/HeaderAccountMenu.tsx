import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  LogIn,
  LogOut,
  Music2,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { GuestMigrationService } from '../../services/guestMigrationService';
import { useAuthStore } from '../../store/useAuthStore';
import { useStartupStore } from '../../store/useStartupStore';

export function HeaderAccountMenu() {
  const navigate = useNavigate();
  const { status, authState, user, guestId, offlineSessionPreserved, logout, beginGuestConversion } =
    useAuthStore();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const isAuthenticated = status === 'authenticated' && Boolean(user);

  useEffect(() => {
    setOpen(false);
  }, [isAuthenticated, authState]);
  const isSignedOut =
    !isAuthenticated &&
    (authState === 'UNAUTHENTICATED' ||
      authState === 'SESSION_EXPIRED' ||
      authState === 'AUTHENTICATION_ERROR');

  if (isSignedOut) {
    return (
      <button
        type="button"
        onClick={() => navigate('/auth')}
        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all relax-focus-ring bg-gradient-to-b from-white to-[#e4e4e4] text-black border border-white shadow-[0_2px_12px_rgba(255,255,255,0.14)] hover:from-[#f3f3f3] hover:to-[#d8d8d8]"
        aria-label="Sign In"
      >
        <LogIn className="h-3.5 w-3.5" />
        <span>Sign In</span>
      </button>
    );
  }

  const initials = (user?.displayName || 'Account')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const guestSummary = !isAuthenticated ? GuestMigrationService.inspectGuestData(guestId) : null;
  const providerLabel =
    user?.authProvider === 'google' ? 'Google' : user ? 'Email' : 'Local Guest';

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={isAuthenticated ? 'Account menu' : 'Guest menu'}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all relax-focus-ring border border-white/[0.14] bg-white/[0.06] text-white hover:bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      >
        {isAuthenticated && user?.artworkUrl ? (
          <img
            src={user.artworkUrl}
            alt=""
            className="h-4 w-4 rounded-full object-cover"
          />
        ) : isAuthenticated ? (
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-bold text-black">
            {initials || 'A'}
          </span>
        ) : (
          <User className="h-3.5 w-3.5" />
        )}
        <span>{isAuthenticated ? 'Account' : 'Guest'}</span>
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-72 rounded-2xl border border-white/[0.14] bg-[#0b0b0b] p-3 shadow-2xl z-50 space-y-2.5"
        >
          {isAuthenticated && user ? (
            <>
              <div className="flex items-center gap-3 pb-2.5 border-b border-white/[0.08]">
                {user.artworkUrl ? (
                  <img
                    src={user.artworkUrl}
                    alt={user.displayName}
                    className="h-10 w-10 rounded-full object-cover border border-white/20 shrink-0"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black text-xs font-bold shrink-0">
                    {initials || 'A'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">
                    {user.username || user.displayName}
                  </div>
                  <div className="truncate text-[11px] text-relax-text-secondary">
                    {user.email}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] text-relax-text-secondary">
                    <ShieldCheck className="h-2.5 w-2.5 text-white" />
                    <span>{providerLabel}</span>
                    {offlineSessionPreserved && <span>· Offline</span>}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <User className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>My Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <Music2 className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>Music Preferences</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <Settings className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>Account Settings</span>
                </button>
              </div>

              <div className="pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    void logout().then(() => {
                      useStartupStore.getState().setState('AUTHENTICATION_REQUIRED');
                    });
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors text-left"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="pb-2.5 border-b border-white/[0.08] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Guest Account</span>
                  <span className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] text-relax-text-secondary">
                    Device Local
                  </span>
                </div>
                {guestSummary && (
                  <p className="text-[11px] text-relax-text-secondary">
                    {guestSummary.playlistsCount} playlists · {guestSummary.likedTracksCount} liked ·{' '}
                    {guestSummary.preferredLanguages.length} languages
                  </p>
                )}
                <p className="text-[10px] text-relax-text-muted leading-relaxed">
                  Guest data is automatically preserved when you convert to a Google or Email account.
                </p>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    beginGuestConversion(guestId);
                    setOpen(false);
                    navigate('/auth');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-white bg-white/[0.07] hover:bg-white/[0.12] transition-colors text-left"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    beginGuestConversion(guestId);
                    setOpen(false);
                    navigate('/auth');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <UserPlus className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>Create Account</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    beginGuestConversion(guestId);
                    setOpen(false);
                    navigate('/auth');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <LogIn className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>Sign In to Existing Account</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-relax-text hover:bg-white/[0.08] transition-colors text-left"
                >
                  <Music2 className="h-3.5 w-3.5 text-relax-text-secondary" />
                  <span>Music Preferences</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
