import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button, Modal } from '@relax/ui';
import { useAuthStore } from '../../store/useAuthStore';

export function GuestMigrationModal() {
  const {
    pendingGuestMigration,
    guestMigrationSummary,
    migrationBusy,
    migrationError,
    executeGuestMigration,
    retryGuestMigration,
    dismissGuestMigration,
  } = useAuthStore();

  if (!pendingGuestMigration || !guestMigrationSummary) {
    return null;
  }

  return (
    <Modal
      open={pendingGuestMigration}
      onClose={dismissGuestMigration}
      title="Merge Guest Music Data"
    >
      <div className="space-y-4">
        <p className="text-xs text-relax-text-secondary leading-relaxed">
          Your guest session has local music data. Merge it into your account without overwriting
          existing playlists, liked songs, or preferences:
        </p>

        <div className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-1.5 text-xs text-relax-text">
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">Playlists</span>
            <span className="font-mono">{guestMigrationSummary.playlistsCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">Liked Songs</span>
            <span className="font-mono">{guestMigrationSummary.likedTracksCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">Preferred Languages</span>
            <span className="font-mono">
              {guestMigrationSummary.preferredLanguages.join(', ') || 'None'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">Favorite Artists</span>
            <span className="font-mono">{guestMigrationSummary.favoriteArtists.length}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">Search History</span>
            <span className="font-mono">{guestMigrationSummary.searchHistoryCount}</span>
          </div>
        </div>

        {migrationError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-white/20 bg-white/[0.06] p-3 text-xs text-white"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{migrationError} Your original guest data is safely preserved.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={migrationBusy}
            onClick={dismissGuestMigration}
          >
            Keep Separate
          </Button>
          {migrationError ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={migrationBusy}
              leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${migrationBusy ? 'animate-spin' : ''}`} />}
              onClick={() => void retryGuestMigration()}
            >
              Retry Migration
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={migrationBusy}
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              onClick={() => void executeGuestMigration({ mergeWithExisting: true })}
            >
              Merge Guest Data
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
