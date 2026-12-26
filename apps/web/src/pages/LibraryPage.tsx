import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FolderPlus, LayoutGrid, List, Play, Plus, Shuffle, Trash2, Upload } from 'lucide-react';
import { toSharedTrack } from '@relax/local-music';
import {
  AlbumCard,
  ArtistCard,
  Badge,
  Button,
  Container,
  Grid,
  IconButton,
  Input,
  Modal,
  Panel,
  PlaylistCard,
  SearchInput,
  Section,
  Select,
  Stack,
  Tabs,
  TrackRow,
} from '@relax/ui';
import { TrackActionsMenu } from '../components/library/TrackActionsMenu';
import { LocalMusicPanel } from '../components/local/LocalMusicPanel';
import { importUnifiedPlaylist } from '../services/playlistCodec';
import { computeSmartPlaylists } from '../services/smartPlaylists';
import { useAppShellStore, type LibrarySortOrder } from '../store/useAppShellStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { playbackController, usePlayerShellStore } from '../store/usePlayerShellStore';

const LIBRARY_SECTIONS = [
  { id: 'liked', label: 'Liked Songs', phase: 'Unified' },
  { id: 'albums', label: 'Saved Albums', phase: 'Unified' },
  { id: 'artists', label: 'Followed Artists', phase: 'Unified' },
  { id: 'playlists', label: 'Playlists', phase: 'Unified' },
  { id: 'recent', label: 'Recently Played', phase: 'Session' },
  { id: 'local', label: 'Local Music', phase: 'Offline' },
  { id: 'downloaded', label: 'Downloaded', phase: 'Phase 16' },
] as const;

export function LibraryPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const importRef = useRef<HTMLInputElement>(null);
  const [filterText, setFilterText] = useState('');
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { libraryViewMode, librarySort, setLibraryViewMode, setLibrarySort } = useAppShellStore();
  const { tracks: localRecords, init: initLocal } = useLocalMusicStore();
  const {
    likedTracks,
    savedAlbums,
    followedArtists,
    playlists,
    collections,
    createPlaylist,
    deletePlaylist,
    importPlaylistData,
    createCollection,
    deleteCollection,
    togglePinCollection,
  } = useLibraryStore();
  const { currentTrack, isPlaying, selectTrack, playCollection, toggleShuffle, togglePlayPause } =
    usePlayerShellStore();

  useEffect(() => {
    void initLocal();
  }, [initLocal]);

  const activeTab = useMemo(() => {
    const valid = LIBRARY_SECTIONS.some((s) => s.id === section);
    return valid && section ? section : 'liked';
  }, [section]);

  const localSharedTracks = useMemo(() => localRecords.map((r) => toSharedTrack(r)), [localRecords]);

  // Combine unified likedTracks with any local tracks marked favorite
  const allLikedTracks = useMemo(() => {
    const map = new Map(likedTracks.map((t) => [t.id, t]));
    for (const r of localRecords) {
      if (r.isFavorite && !map.has(r.id)) {
        map.set(r.id, toSharedTrack(r));
      }
    }
    const q = filterText.trim().toLowerCase();
    const list = [...map.values()].filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artists.some((a) => a.name.toLowerCase().includes(q))
      );
    });
    if (librarySort === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (librarySort === 'artist') {
      return [...list].sort((a, b) =>
        (a.artists[0]?.name ?? '').localeCompare(b.artists[0]?.name ?? '')
      );
    }
    return list;
  }, [likedTracks, localRecords, filterText, librarySort]);

  const smartPlaylists = useMemo(
    () => computeSmartPlaylists(localSharedTracks, allLikedTracks),
    [localSharedTracks, allLikedTracks]
  );

  const recentHistory = playbackController.history.getEntries();

  const handleImportFile = async (file: File) => {
    try {
      setImportError(null);
      const text = await file.text();
      const parsed = importUnifiedPlaylist(text, file.name.replace(/\.[^.]+$/, ''));
      const created = importPlaylistData(parsed.title, parsed.tracks);
      navigate(`/playlist/${created.id}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import playlist.');
    }
  };

  const renderSectionContent = (sec: (typeof LIBRARY_SECTIONS)[number]) => {
    if (sec.id === 'local') {
      return <LocalMusicPanel filterText={filterText} />;
    }

    if (sec.id === 'liked') {
      return allLikedTracks.length === 0 ? (
        <Panel className="space-y-3">
          <h2 className="text-base font-semibold text-relax-text">Liked Songs</h2>
          <p className="text-sm text-relax-text-secondary">
            Tap the heart icon on any local or online track to add it to your Liked Songs.
          </p>
        </Panel>
      ) : (
        <Stack gap="md">
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Play className="h-3.5 w-3.5" />}
              onClick={() => playCollection(allLikedTracks, 0)}
            >
              Play All ({allLikedTracks.length})
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Shuffle className="h-3.5 w-3.5" />}
              onClick={() => {
                toggleShuffle();
                playCollection(allLikedTracks, 0);
              }}
            >
              Shuffle
            </Button>
          </div>
          <div className="divide-y divide-relax-border border border-relax-border">
            {allLikedTracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isActive={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  onPlay={selectTrack}
                  onPause={togglePlayPause}
                  actions={<TrackActionsMenu track={track} />}
                />
              );
            })}
          </div>
        </Stack>
      );
    }

    if (sec.id === 'albums') {
      return savedAlbums.length === 0 ? (
        <Panel className="text-sm text-relax-text-secondary">
          No saved albums yet. Save an album from an Album page to see it here.
        </Panel>
      ) : (
        <Grid cols={4}>
          {savedAlbums.map((alb) => (
            <AlbumCard
              key={alb.id}
              id={alb.id}
              title={alb.title}
              artistName="Saved Album"
              year={alb.releaseDate}
              artworkUrl={alb.artworkUrl}
              onSelect={(id) => navigate(`/album/${id}`)}
            />
          ))}
        </Grid>
      );
    }

    if (sec.id === 'artists') {
      return followedArtists.length === 0 ? (
        <Panel className="text-sm text-relax-text-secondary">
          No followed artists yet. Follow an artist from an Artist page to see them here.
        </Panel>
      ) : (
        <Grid cols={4}>
          {followedArtists.map((art) => (
            <ArtistCard
              key={art.id}
              id={art.id}
              name={art.name}
              imageUrl={art.imageUrl}
              onSelect={(id) => navigate(`/artist/${id}`)}
            />
          ))}
        </Grid>
      );
    }

    if (sec.id === 'recent') {
      return recentHistory.length === 0 ? (
        <Panel className="text-sm text-relax-text-secondary">No tracks played in this session yet.</Panel>
      ) : (
        <div className="divide-y divide-relax-border border border-relax-border">
          {recentHistory.map((entry, idx) => {
            const isCurrent = currentTrack?.id === entry.track.id;
            return (
              <TrackRow
                key={entry.historyId}
                track={entry.track}
                index={idx}
                isActive={isCurrent}
                isPlaying={isCurrent && isPlaying}
                onPlay={selectTrack}
                onPause={togglePlayPause}
                actions={<TrackActionsMenu track={entry.track} />}
              />
            );
          })}
        </div>
      );
    }

    if (sec.id === 'playlists') {
      const q = filterText.trim().toLowerCase();
      const filteredPlaylists = playlists.filter((p) => !q || p.title.toLowerCase().includes(q));

      return (
        <Stack gap="lg">
          <Panel className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
              <Input
                label="New Mixed-Source Playlist"
                value={newPlaylistTitle}
                onChange={(e) => setNewPlaylistTitle(e.target.value)}
                placeholder="Playlist name..."
              />
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  if (newPlaylistTitle.trim()) {
                    const created = createPlaylist(newPlaylistTitle);
                    setNewPlaylistTitle('');
                    navigate(`/playlist/${created.id}`);
                  }
                }}
              >
                Create
              </Button>
              <Button
                variant="outline"
                size="md"
                leftIcon={<Upload className="h-4 w-4" />}
                onClick={() => importRef.current?.click()}
              >
                Import M3U / JSON
              </Button>
              <input
                ref={importRef}
                type="file"
                accept=".m3u,.m3u8,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
              />
            </div>
            {importError && <p className="text-xs text-relax-text">{importError}</p>}
          </Panel>

          <Section title="Your Playlists">
            {filteredPlaylists.length === 0 ? (
              <Panel className="text-sm text-relax-text-secondary">
                No playlists yet. Create one above or import an M3U/JSON playlist.
              </Panel>
            ) : (
              <Grid cols={4}>
                {filteredPlaylists.map((pl) => (
                  <div key={pl.id} className="relative group">
                    <PlaylistCard
                      id={pl.id}
                      title={pl.title}
                      description={pl.description}
                      trackCount={pl.entries.length}
                      artworkUrl={pl.artworkUrl}
                      onSelect={(id) => navigate(`/playlist/${id}`)}
                      onPlay={() => {
                        if (pl.entries.length > 0) {
                          playCollection(
                            pl.entries.map((e) => e.track),
                            0
                          );
                        }
                      }}
                    />
                    <IconButton
                      aria-label={`Delete playlist ${pl.title}`}
                      size="sm"
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100 bg-relax-bg/80"
                      onClick={() => setConfirmDeleteId(pl.id)}
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                    />
                  </div>
                ))}
              </Grid>
            )}
          </Section>

          <Section title="Smart Playlists" subtitle="Rule-based automatic collections">
            <Grid cols={3}>
              {smartPlaylists.map((sp) => (
                <Panel key={sp.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-relax-text">{sp.title}</h3>
                    <Badge variant="outline">{sp.tracks.length} tracks</Badge>
                  </div>
                  <p className="text-xs text-relax-text-secondary">{sp.description}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={sp.tracks.length === 0}
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                    onClick={() => playCollection(sp.tracks, 0)}
                  >
                    Play Smart Playlist
                  </Button>
                </Panel>
              ))}
            </Grid>
          </Section>

          <Section title="Custom Collections & Folders">
            <Panel className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                <Input
                  label="New Collection Folder"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Collection name..."
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<FolderPlus className="h-4 w-4" />}
                  onClick={() => {
                    if (newCollectionName.trim()) {
                      createCollection(newCollectionName);
                      setNewCollectionName('');
                    }
                  }}
                >
                  Add Folder
                </Button>
              </div>
              {collections.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-relax-border">
                  {collections.map((col) => (
                    <div key={col.id} className="flex items-center justify-between text-sm py-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-relax-text">{col.name}</span>
                        {col.pinned && <Badge variant="outline">Pinned</Badge>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => togglePinCollection(col.id)}>
                          {col.pinned ? 'Unpin' : 'Pin'}
                        </Button>
                        <IconButton
                          aria-label={`Delete folder ${col.name}`}
                          size="sm"
                          onClick={() => deleteCollection(col.id)}
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </Section>
        </Stack>
      );
    }

    return (
      <Panel className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-relax-text">{sec.label}</h2>
          <Badge variant="outline">{sec.phase}</Badge>
        </div>
        <p className="text-sm text-relax-text-secondary">
          Licensed offline streaming downloads are scheduled for Phase 16. Use Local Music for offline playback of your own files.
        </p>
        <Button variant="primary" size="sm" onClick={() => navigate('/library/local')}>
          Open Local Music
        </Button>
      </Panel>
    );
  };

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text">Your Library</h1>
            <p className="text-sm text-relax-text-secondary mt-1">
              Liked songs, albums, artists, playlists, and local music.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <IconButton
              aria-label="Grid view"
              aria-pressed={libraryViewMode === 'grid'}
              variant={libraryViewMode === 'grid' ? 'surface' : 'ghost'}
              size="sm"
              onClick={() => setLibraryViewMode('grid')}
              icon={<LayoutGrid className="h-4 w-4" />}
            />
            <IconButton
              aria-label="List view"
              aria-pressed={libraryViewMode === 'list'}
              variant={libraryViewMode === 'list' ? 'surface' : 'ghost'}
              size="sm"
              onClick={() => setLibraryViewMode('list')}
              icon={<List className="h-4 w-4" />}
            />
          </div>
        </header>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <SearchInput
            value={filterText}
            onValueChange={setFilterText}
            placeholder="Filter in library..."
            aria-label="Filter library"
            className="sm:max-w-xs"
          />
          <div className="w-full sm:w-48">
            <Select
              aria-label="Sort library"
              value={librarySort}
              onChange={(e) => setLibrarySort(e.target.value as LibrarySortOrder)}
              options={[
                { value: 'recent', label: 'Sort: Recently Added' },
                { value: 'title', label: 'Sort: Title' },
                { value: 'artist', label: 'Sort: Artist' },
              ]}
            />
          </div>
        </div>

        <Tabs
          activeId={activeTab}
          onChange={(id) => navigate(`/library/${id}`)}
          items={LIBRARY_SECTIONS.map((sec) => ({
            id: sec.id,
            label: sec.label,
            content: renderSectionContent(sec),
          }))}
        />
      </Stack>

      <Modal
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        title="Delete Playlist?"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (confirmDeleteId) deletePlaylist(confirmDeleteId);
                setConfirmDeleteId(null);
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-relax-text-secondary">
          This removes the playlist from your RELAX library. Original audio files will not be deleted.
        </p>
      </Modal>
    </Container>
  );
}
