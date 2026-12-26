import { useEffect, useState } from 'react';
import { RefreshCw, Radio } from 'lucide-react';
import { Badge, Button, Container, Panel, Section, Select, Spinner, Stack, TrackRow } from '@relax/ui';
import { useDiscoveryStore } from '../store/useDiscoveryStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';
import { useSpotifyStore } from '../store/useSpotifyStore';

export function ExplorePage() {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const {
    taxonomy,
    trendingSection,
    categorySection,
    categoryLoading,
    loadExploreData,
    loadCategory,
    startRadio,
  } = useDiscoveryStore();
  const { currentTrack, isPlaying, selectTrack, togglePlayPause } = usePlayerShellStore();
  const {
    status: spotifyStatus,
    market: spotifyMarket,
    newReleases: spotifyNewReleases,
    followedReleases: spotifyFollowedReleases,
    loading: spotifyLoading,
    refreshStatus: refreshSpotifyStatus,
    setMarket: setSpotifyMarket,
    fetchNewReleases: fetchSpotifyNewReleases,
    fetchFollowedReleases: fetchSpotifyFollowedReleases,
  } = useSpotifyStore();

  useEffect(() => {
    void loadExploreData();
    void refreshSpotifyStatus().then(() => {
      void fetchSpotifyNewReleases();
      void fetchSpotifyFollowedReleases();
    });
  }, [loadExploreData, refreshSpotifyStatus, fetchSpotifyNewReleases, fetchSpotifyFollowedReleases]);

  const handleSelectCategory = (type: 'genres' | 'moods' | 'languages', value: string) => {
    setSelectedLabel(value);
    void loadCategory(type, value);
  };

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text">Explore</h1>
            <p className="text-sm text-relax-text-secondary mt-1">
              Trending charts, genres, moods, regional languages, and discovery radio.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Radio className="h-3.5 w-3.5" />}
            onClick={() => void startRadio('trending', 'Global Trending')}
          >
            Start Trending Radio
          </Button>
        </header>

        <Section title="Genres">
          <div className="flex flex-wrap gap-2">
            {taxonomy.genres.map((genre) => (
              <Button
                key={genre}
                variant={selectedLabel === genre ? 'primary' : 'outline'}
                size="sm"
                onClick={() => handleSelectCategory('genres', genre)}
              >
                {genre}
              </Button>
            ))}
          </div>
        </Section>

        <Section title="Moods & Activities">
          <div className="flex flex-wrap gap-2">
            {taxonomy.moods.map((mood) => (
              <Button
                key={mood}
                variant={selectedLabel === mood ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => handleSelectCategory('moods', mood)}
              >
                {mood}
              </Button>
            ))}
          </div>
        </Section>

        <Section title="Regional & Languages (Indian & International)">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {taxonomy.indianLanguages.map((lang) => (
                <Button
                  key={lang}
                  variant={selectedLabel === lang ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleSelectCategory('languages', lang)}
                >
                  {lang}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {taxonomy.internationalLanguages.map((lang) => (
                <Button
                  key={lang}
                  variant={selectedLabel === lang ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => handleSelectCategory('languages', lang)}
                >
                  {lang}
                </Button>
              ))}
            </div>
          </div>
        </Section>

        {selectedLabel && (
          <Section
            title={`Category: ${selectedLabel}`}
            action={
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Radio className="h-3.5 w-3.5" />}
                onClick={() => void startRadio('genre', selectedLabel)}
              >
                {selectedLabel} Radio
              </Button>
            }
          >
            {categoryLoading ? (
              <Panel className="flex items-center gap-3 py-6 justify-center">
                <Spinner size="md" />
                <span className="text-sm text-relax-text-secondary">Loading {selectedLabel}...</span>
              </Panel>
            ) : categorySection && categorySection.tracks.length > 0 ? (
              <div className="divide-y divide-relax-border border border-relax-border">
                {categorySection.tracks.map((track, idx) => {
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
                    />
                  );
                })}
              </div>
            ) : (
              <Panel className="text-sm text-relax-text-secondary">
                No tracks returned for {selectedLabel} from connected providers.
              </Panel>
            )}
          </Section>
        )}

        <Section
          title="Weekly Trending Chart"
          subtitle="Live trending audio tracks from connected catalogs"
          action={<Badge variant="outline">{trendingSection?.source ?? 'multi-provider'}</Badge>}
        >
          {trendingSection && trendingSection.tracks.length > 0 ? (
            <div className="divide-y divide-relax-border border border-relax-border">
              {trendingSection.tracks.map((track, idx) => {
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
                  />
                );
              })}
            </div>
          ) : (
            <Panel className="text-sm text-relax-text-secondary">
              Trending chart is temporarily unavailable. Check your provider settings or try refreshing.
            </Panel>
          )}
        </Section>

        <Section
          title="Spotify New Releases"
          subtitle="Dynamic new albums, singles, and followed-artist releases"
          action={
            <div className="flex items-center gap-2">
              <Select
                aria-label="Spotify Market"
                value={spotifyMarket}
                onChange={(e) => {
                  setSpotifyMarket(e.target.value);
                  void fetchSpotifyNewReleases({ refresh: true });
                }}
                options={[
                  { value: 'IN', label: 'India (IN)' },
                  { value: 'US', label: 'United States (US)' },
                  { value: 'GB', label: 'United Kingdom (GB)' },
                  { value: 'JP', label: 'Japan (JP)' },
                  { value: 'KR', label: 'South Korea (KR)' },
                ]}
              />
              <Button
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void fetchSpotifyNewReleases({ refresh: true })}
                disabled={spotifyLoading}
              >
                Refresh
              </Button>
            </div>
          }
        >
          {spotifyNewReleases.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {spotifyNewReleases.map((rel) => (
                <Panel key={rel.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-relax-text truncate">{rel.title}</span>
                    <Badge variant="outline">{rel.editionType}</Badge>
                  </div>
                  <p className="text-xs text-relax-text-secondary truncate">
                    {rel.artists?.map((a) => a.name).filter(Boolean).join(', ') || rel.artistName || 'Spotify Release'}
                  </p>
                  <p className="text-[11px] text-relax-text-muted">
                    {rel.albumType.toUpperCase()} · {rel.releaseDate ?? 'Recent'}
                  </p>
                </Panel>
              ))}
            </div>
          ) : (
            <Panel className="text-sm text-relax-text-secondary">
              {spotifyStatus?.clientIdConfigured || spotifyStatus?.oauthConnected
                ? 'Click Refresh to load latest Spotify releases for this market.'
                : 'Spotify credentials not configured yet. Connect Spotify in Settings → Online Music to load dynamic new releases.'}
            </Panel>
          )}

          {spotifyFollowedReleases.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                New From Followed Artists
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {spotifyFollowedReleases.slice(0, 6).map((rel) => (
                  <Panel key={rel.id} className="space-y-1">
                    <p className="text-sm font-medium text-relax-text truncate">{rel.title}</p>
                    <p className="text-xs text-relax-text-secondary truncate">{rel.artistName}</p>
                    <p className="text-[11px] text-relax-text-muted">{rel.releaseDate}</p>
                  </Panel>
                ))}
              </div>
            </div>
          )}
        </Section>
      </Stack>
    </Container>
  );
}
