import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ArtistDetail } from '@relax/shared-types';
import {
  AlbumCard,
  ArtistCard,
  ArtistPoster,
  Breadcrumb,
  Button,
  Container,
  Grid,
  Panel,
  Section,
  Spinner,
  Stack,
  TrackRow,
} from '@relax/ui';
import { catalogService } from '../services/catalogService';
import { useAppShellStore } from '../store/useAppShellStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

export function ArtistPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [artist, setArtist] = useState<ArtistDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const { followedArtistIds, toggleFollowedArtist } = useAppShellStore();
  const { selectTrack } = usePlayerShellStore();

  useEffect(() => {
    let active = true;
    setLoading(true);
    catalogService
      .getArtist(id)
      .then((data) => {
        if (active) setArtist(data);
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
          <span className="text-sm text-relax-text-secondary">Loading artist...</span>
        </Panel>
      </Container>
    );
  }

  if (!artist) {
    return (
      <Container>
        <Stack gap="md">
          <Breadcrumb items={[{ label: 'Library', onClick: () => navigate('/library/artists') }, { label: 'Artist' }]} />
          <Panel className="space-y-3">
            <h1 className="text-xl font-semibold text-relax-text">Artist Unavailable</h1>
            <p className="text-sm text-relax-text-secondary">
              Artist &ldquo;{id}&rdquo; could not be loaded because no local library or streaming provider is connected yet.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate('/library/artists')}>
              Back to Artists
            </Button>
          </Panel>
        </Stack>
      </Container>
    );
  }

  const isFollowing = followedArtistIds.includes(artist.id);

  return (
    <Container>
      <Stack gap="lg">
        <Breadcrumb items={[{ label: 'Library', onClick: () => navigate('/library/artists') }, { label: artist.name }]} />

        <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end border-b border-relax-border pb-6">
          <div className="w-36 sm:w-44 shrink-0">
            <ArtistPoster src={artist.imageUrl} artistName={artist.name} variant="circle" />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">Artist</p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-relax-text">{artist.name}</h1>
            {artist.biography && <p className="text-sm text-relax-text-secondary max-w-2xl">{artist.biography}</p>}
            <Button
              variant={isFollowing ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => toggleFollowedArtist(artist.id)}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </Button>
          </div>
        </div>

        {artist.popularTracks.length > 0 && (
          <Section title="Popular Tracks">
            <div className="divide-y divide-relax-border border border-relax-border">
              {artist.popularTracks.map((track, idx) => (
                <TrackRow key={track.id} track={track} index={idx} onPlay={selectTrack} />
              ))}
            </div>
          </Section>
        )}

        {artist.albums.length > 0 && (
          <Section title="Albums">
            <Grid cols={4}>
              {artist.albums.map((alb) => (
                <AlbumCard
                  key={alb.id}
                  id={alb.id}
                  title={alb.title}
                  artistName={artist.name}
                  year={alb.releaseDate}
                  artworkUrl={alb.artworkUrl}
                  onSelect={(albumId) => navigate(`/album/${albumId}`)}
                />
              ))}
            </Grid>
          </Section>
        )}

        {artist.relatedArtists.length > 0 && (
          <Section title="Related Artists">
            <Grid cols={4}>
              {artist.relatedArtists.map((rel) => (
                <ArtistCard
                  key={rel.id}
                  id={rel.id}
                  name={rel.name}
                  imageUrl={rel.imageUrl}
                  onSelect={(artistId) => navigate(`/artist/${artistId}`)}
                />
              ))}
            </Grid>
          </Section>
        )}
      </Stack>
    </Container>
  );
}
