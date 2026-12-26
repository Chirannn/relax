import { useState } from 'react';
import { Heart, ListPlus, MoreHorizontal, Play, Radio, SkipForward } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { Button, Dropdown, IconButton, Modal, Stack } from '@relax/ui';
import { useDiscoveryStore } from '../../store/useDiscoveryStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

export interface TrackActionsMenuProps {
  track: Track;
}

export function TrackActionsMenu({ track }: TrackActionsMenuProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const { isTrackLiked, toggleLikeTrack, playlists, addTrackToPlaylist, createPlaylist } =
    useLibraryStore();
  const { selectTrack, playNextTrack, enqueueTrack } = usePlayerShellStore();
  const { startRadio } = useDiscoveryStore();

  const liked = isTrackLiked(track.id);

  return (
    <div className="flex items-center gap-1 shrink-0">
      <IconButton
        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
        aria-pressed={liked}
        size="sm"
        onClick={() => toggleLikeTrack(track)}
        icon={<Heart className="h-3.5 w-3.5" fill={liked ? '#FFFFFF' : 'none'} />}
      />

      <Dropdown
        trigger={
          <IconButton
            aria-label={`More actions for ${track.title}`}
            size="sm"
            icon={<MoreHorizontal className="h-4 w-4" />}
          />
        }
        items={[
          {
            id: 'play-now',
            label: 'Play Now',
            icon: <Play className="h-3.5 w-3.5" />,
            onSelect: () => selectTrack(track),
          },
          {
            id: 'play-next',
            label: 'Play Next',
            icon: <SkipForward className="h-3.5 w-3.5" />,
            onSelect: () => playNextTrack(track),
          },
          {
            id: 'add-queue',
            label: 'Add to Queue',
            icon: <ListPlus className="h-3.5 w-3.5" />,
            onSelect: () => enqueueTrack(track),
          },
          {
            id: 'add-playlist',
            label: 'Add to Playlist',
            icon: <ListPlus className="h-3.5 w-3.5" />,
            onSelect: () => setPickerOpen(true),
          },
          {
            id: 'start-radio',
            label: 'Start Radio',
            icon: <Radio className="h-3.5 w-3.5" />,
            onSelect: () =>
              void startRadio(
                track.sourceType === 'local' ? 'local' : 'genre',
                track.genre || track.title
              ),
          },
        ]}
      />

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Add "${track.title}" to Playlist`}
      >
        <Stack gap="sm">
          {playlists.length === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-relax-text-secondary">You have no playlists yet.</p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const pl = createPlaylist('My Playlist');
                  addTrackToPlaylist(pl.id, track);
                  setPickerOpen(false);
                }}
              >
                Create &ldquo;My Playlist&rdquo; &amp; Add
              </Button>
            </div>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  addTrackToPlaylist(pl.id, track);
                  setPickerOpen(false);
                }}
                className="flex items-center justify-between p-3 bg-relax-bg-secondary border border-relax-border hover:bg-relax-surface text-left relax-focus-ring"
              >
                <span className="text-sm font-medium text-relax-text truncate">{pl.title}</span>
                <span className="text-xs text-relax-text-muted">{pl.entries.length} tracks</span>
              </button>
            ))
          )}
        </Stack>
      </Modal>
    </div>
  );
}
