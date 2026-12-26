import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, Download, Pencil, Play, Share2, Shuffle, Trash2 } from 'lucide-react';
import { formatDurationMs } from '@relax/utilities';
import {
  Badge,
  Breadcrumb,
  Button,
  Container,
  IconButton,
  Input,
  Modal,
  Panel,
  PlaylistCover,
  SearchInput,
  Section,
  Stack,
  TrackRow,
} from '@relax/ui';
import { exportUnifiedPlaylist, type PlaylistExportFormat } from '../services/playlistCodec';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

export function PlaylistPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [exportOutput, setExportOutput] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  const {
    playlists,
    updatePlaylistMeta,
    duplicatePlaylist,
    removeEntryFromPlaylist,
    reorderPlaylist,
  } = useLibraryStore();
  const { currentTrack, isPlaying, selectTrack, playCollection, toggleShuffle, togglePlayPause } =
    usePlayerShellStore();

  const playlist = playlists.find((p) => p.id === id);

  if (!playlist) {
    return (
      <Container>
        <Stack gap="md">
          <Breadcrumb
            items={[{ label: 'Library', onClick: () => navigate('/library/playlists') }, { label: 'Playlist' }]}
          />
          <Panel className="space-y-3">
            <h1 className="text-xl font-semibold text-relax-text">Playlist Unavailable</h1>
            <p className="text-sm text-relax-text-secondary">
              Playlist &ldquo;{id}&rdquo; was not found in your library.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate('/library/playlists')}>
              Back to Playlists
            </Button>
          </Panel>
        </Stack>
      </Container>
    );
  }

  const totalDurationMs = playlist.entries.reduce((acc, e) => acc + e.track.durationMs, 0);
  const q = searchText.trim().toLowerCase();
  const visibleEntries = playlist.entries.filter((e) => {
    if (!q) return true;
    return (
      e.track.title.toLowerCase().includes(q) ||
      e.track.artists.some((a) => a.name.toLowerCase().includes(q))
    );
  });

  const handleExport = (fmt: PlaylistExportFormat) => {
    setExportOutput(exportUnifiedPlaylist(playlist, fmt));
  };

  return (
    <Container>
      <Stack gap="lg">
        <Breadcrumb
          items={[{ label: 'Library', onClick: () => navigate('/library/playlists') }, { label: playlist.title }]}
        />

        <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end border-b border-relax-border pb-6">
          <PlaylistCover src={playlist.artworkUrl} playlistTitle={playlist.title} size="lg" />
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">Playlist</p>
              <Badge variant="outline">{playlist.visibility}</Badge>
              <Badge variant="default">Rev {playlist.revision}</Badge>
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-relax-text">{playlist.title}</h1>
            {playlist.description && <p className="text-sm text-relax-text-secondary">{playlist.description}</p>}
            <p className="text-xs text-relax-text-secondary">
              By {playlist.ownerName} • {playlist.entries.length} tracks • {formatDurationMs(totalDurationMs)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Play className="h-4 w-4" />}
                disabled={playlist.entries.length === 0}
                onClick={() =>
                  playCollection(
                    playlist.entries.map((e) => e.track),
                    0
                  )
                }
              >
                Play
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Shuffle className="h-4 w-4" />}
                onClick={() => {
                  toggleShuffle();
                  if (playlist.entries.length > 0) {
                    playCollection(
                      playlist.entries.map((e) => e.track),
                      0
                    );
                  }
                }}
              >
                Shuffle
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => {
                  setEditTitle(playlist.title);
                  setEditDesc(playlist.description ?? '');
                  setEditOpen(true);
                }}
              >
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  const copy = duplicatePlaylist(playlist.id);
                  if (copy) navigate(`/playlist/${copy.id}`);
                }}
              >
                Duplicate
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => handleExport('m3u')}
              >
                Export M3U
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Share2 className="h-3.5 w-3.5" />}
                onClick={() =>
                  setShareNotice(
                    'Public playlist sharing requires user account authentication (Phase 10).'
                  )
                }
              >
                Share
              </Button>
            </div>
            {shareNotice && <p className="text-xs text-relax-text-secondary">{shareNotice}</p>}
          </div>
        </div>

        <SearchInput
          value={searchText}
          onValueChange={setSearchText}
          placeholder="Search inside playlist..."
          aria-label="Search playlist tracks"
          className="max-w-sm"
        />

        <Section title="Tracks">
          {visibleEntries.length === 0 ? (
            <Panel className="text-sm text-relax-text-secondary">
              This playlist has no tracks yet. Add songs from Search, Explore, or Your Library.
            </Panel>
          ) : (
            <div className="divide-y divide-relax-border border border-relax-border">
              {visibleEntries.map((entry, idx) => {
                const isCurrent = currentTrack?.id === entry.track.id;
                return (
                  <TrackRow
                    key={entry.entryId}
                    track={entry.track}
                    index={idx}
                    isActive={isCurrent}
                    isPlaying={isCurrent && isPlaying}
                    onPlay={selectTrack}
                    onPause={togglePlayPause}
                    actions={
                      <div className="flex items-center gap-1">
                        <IconButton
                          aria-label={`Move ${entry.track.title} up`}
                          size="sm"
                          disabled={idx === 0 || Boolean(q)}
                          onClick={() => reorderPlaylist(playlist.id, idx, idx - 1)}
                          icon={<ArrowUp className="h-3.5 w-3.5" />}
                        />
                        <IconButton
                          aria-label={`Move ${entry.track.title} down`}
                          size="sm"
                          disabled={idx === visibleEntries.length - 1 || Boolean(q)}
                          onClick={() => reorderPlaylist(playlist.id, idx, idx + 1)}
                          icon={<ArrowDown className="h-3.5 w-3.5" />}
                        />
                        <IconButton
                          aria-label={`Remove ${entry.track.title}`}
                          size="sm"
                          onClick={() => removeEntryFromPlaylist(playlist.id, entry.entryId)}
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      </div>
                    }
                  />
                );
              })}
            </div>
          )}
        </Section>
      </Stack>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Playlist"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                updatePlaylistMeta(playlist.id, { title: editTitle, description: editDesc });
                setEditOpen(false);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Stack gap="md">
          <Input label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          <Input label="Description" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
        </Stack>
      </Modal>

      <Modal
        open={exportOutput !== null}
        onClose={() => setExportOutput(null)}
        title="Export Playlist"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => handleExport('m3u')}>
              M3U
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('json')}>
              JSON
            </Button>
            <Button variant="primary" size="sm" onClick={() => setExportOutput(null)}>
              Close
            </Button>
          </div>
        }
      >
        <pre className="text-xs bg-relax-bg border border-relax-border p-3 overflow-x-auto max-h-64 text-relax-text-secondary">
          {exportOutput}
        </pre>
      </Modal>
    </Container>
  );
}
