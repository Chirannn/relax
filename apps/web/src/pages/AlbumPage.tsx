import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Heart, ListPlus, MoreHorizontal, Play, Shuffle } from 'lucide-react';
import type { AlbumDetail } from '@relax/shared-types';
import { formatDurationMs } from '@relax/utilities';
import {
  AlbumCover,
  Breadcrumb,
  Button,
  Container,
  Dropdown,
  IconButton,
  Panel,
  Section,
  Spinner,
  Stack,
  TrackRow,
} from '@relax/ui';
import { catalogService } from '../services/catalogService';
import { useAppShellStore } from '../store/useAppShellStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

export function AlbumPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const { savedAlbumIds, toggleSavedAlbum } = useAppShellStore();
  const { selectTrack, enqueueTrack, toggleShuffle } = usePlayerShellStore();

  useEffect(() => {
    let active = true;
    setLoading(true);
    catalogService
      .getAlbum(id)
      .then((data) => {
        if (active) setAlbum(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <Container>
        <Panel className="flex items-center gap-3 py-10 justify-center">
          <Spinner size="md" />
          <span className="text-sm text-relax-text-secondary">Loading album...</span>
        </Panel>
      </Container>
    );
  }

  if (!album) {
    return (
      <Container>
        <Stack gap="md">
          <Breadcrumb items={[{ label: 'Library', onClick: () => navigate('/library/albums') }, { label: 'Album' }]} />
          <Panel className="space-y-3">
            <h1 className="text-xl font-semibold text-relax-text">Album Unavailable</h1>
            <p className="text-sm text-relax-text-secondary">
              Album &ldquo;{id}&rdquo; could not be loaded because no local library or streaming provider is connected yet.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate('/library/albums')}>
              Back to Albums
            </Button>
          </Panel>
        </Stack>
      </Container>
    );
  }

  const totalDurationMs = album.tracks.reduce((acc, t) => acc + t.durationMs, 0);
  const isSaved = savedAlbumIds.includes(album.id);

  return (
    <Container>
      <Stack gap="lg">
        <Breadcrumb
          items={[
            { label: 'Library', onClick: () => navigate('/library/albums') },
            { label: album.artist.name, onClick: () => navigate(`/artist/${album.artist.id}`) },
            { label: album.title },
          ]}
        />

        <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end border-b border-relax-border pb-6">
          <AlbumCover src={album.artworkUrl} albumTitle={album.title} size="lg" />
          <div className="space-y-3 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">Album</p>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-relax-text">{album.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-relax-text-secondary">
              <button
                type="button"
                onClick={() => navigate(`/artist/${album.artist.id}`)}
                className="text-relax-text font-medium hover:underline relax-focus-ring"
              >
                {album.artist.name}
              </button>
              {album.releaseDate && <span>• {album.releaseDate}</span>}
              <span>• {album.tracks.length} tracks</span>
              <span>• {formatDurationMs(totalDurationMs)}</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Play className="h-4 w-4" />}
                disabled={album.tracks.length === 0}
                onClick={() => album.tracks[0] && selectTrack(album.tracks[0])}
              >
                Play
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Shuffle className="h-4 w-4" />}
                onClick={toggleShuffle}
              >
                Shuffle
              </Button>
              <Button
                variant={isSaved ? 'secondary' : 'outline'}
                size="sm"
                leftIcon={<Heart className="h-4 w-4" />}
                onClick={() => toggleSavedAlbum(album.id)}
              >
                {isSaved ? 'Saved' : 'Save Album'}
              </Button>
            </div>
          </div>
        </div>

        <Section title="Tracks">
          <div className="divide-y divide-relax-border border border-relax-border">
            {album.tracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                onPlay={selectTrack}
                actions={
                  <Dropdown
                    trigger={
                      <IconButton
                        aria-label={`More options for ${track.title}`}
                        size="sm"
                        icon={<MoreHorizontal className="h-4 w-4" />}
                      />
                    }
                    items={[
                      {
                        id: 'queue',
                        label: 'Add to Queue',
                        icon: <ListPlus className="h-3.5 w-3.5" />,
                        onSelect: () => enqueueTrack(track),
                      },
                    ]}
                  />
                }
              />
            ))}
          </div>
        </Section>
      </Stack>
    </Container>
  );
}
