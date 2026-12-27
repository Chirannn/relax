import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, History, Trash2 } from 'lucide-react';
import type { SearchResults, Track } from '@relax/shared-types';
import {
  Badge,
  Button,
  Container,
  Panel,
  Section,
  Spinner,
  Stack,
  Tabs,
  TrackCard,
  TrackRow,
} from '@relax/ui';
import { TrackActionsMenu } from '../components/library/TrackActionsMenu';
import { ScatteredTrackGrid } from '../components/media/ScatteredTrackGrid';
import { catalogService } from '../services/catalogService';
import { useAppShellStore } from '../store/useAppShellStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';
import { useSpotifyStore } from '../store/useSpotifyStore';

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'songs', label: 'Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'genres', label: 'Genres' },
  { id: 'podcasts', label: 'Podcasts' },
] as const;

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerConnected, setProviderConnected] = useState<boolean>(false);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [topResult, setTopResult] = useState<Track | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);

  const { searchHistory, addSearchHistory, clearSearchHistory, sourceFilter } = useAppShellStore();
  const { currentTrack, isPlaying, selectTrack, togglePlayPause } = usePlayerShellStore();
  const {
    searchTracks: spotifyTracks,
    searchTotal: spotifyTotal,
    searchHasMore: spotifyHasMore,
    loading: spotifyLoading,
    searchCatalog: searchSpotifyCatalog,
  } = useSpotifyStore();

  useEffect(() => {
    const qParam = searchParams.get('q') ?? '';
    setQuery(qParam);
    if (!qParam.trim()) {
      setResults(null);
      setTopResult(null);
      setDidYouMean(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    catalogService
      .search(qParam, controller.signal, sourceFilter)
      .then((res) => {
        if (!controller.signal.aborted) {
          setProviderConnected(res.providerConnected);
          setResults(res.results);
          setTopResult(res.topResult);
          setDidYouMean(res.didYouMean);
          addSearchHistory(qParam);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Search failed');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [searchParams, sourceFilter, addSearchHistory]);

  const submitQuery = (q: string) => {
    const trimmed = q.trim();
    setSearchParams(trimmed ? { q: trimmed } : {});
  };

  const renderCategoryBody = () => {
    if (loading) {
      return (
        <Panel className="flex items-center gap-3 py-8 justify-center">
          <Spinner size="md" />
          <span className="text-sm text-relax-text-secondary">Searching...</span>
        </Panel>
      );
    }

    if (error) {
      return (
        <Panel className="space-y-2">
          <p className="text-sm font-medium text-relax-text">Search Error</p>
          <p className="text-sm text-relax-text-secondary">{error}</p>
        </Panel>
      );
    }

    if (!query.trim()) {
      return (
        <Panel className="space-y-3">
          <p className="text-sm font-medium text-relax-text">Search RELAX</p>
          <p className="text-sm text-relax-text-secondary">
            Search across songs, albums, artists, playlists, and genres. Supports syntax like{' '}
            <code className="text-relax-text">artist:&quot;Name&quot;</code>,{' '}
            <code className="text-relax-text">source:local</code>, or{' '}
            <code className="text-relax-text">format:flac</code>.
          </p>
        </Panel>
      );
    }

    if (!providerConnected || !results) {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      return (
        <Panel className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-relax-text">
              {isOffline ? 'No Internet Connection' : 'Online Search Unavailable'}
            </p>
            <Badge variant="outline">{isOffline ? 'Offline' : 'Connection Issue'}</Badge>
          </div>
          <p className="text-sm text-relax-text-secondary">
            {isOffline
              ? `Cannot search online for “${query}” while offline. Your local library remains searchable.`
              : `Could not reach the online music service for “${query}”. Please check your connection and try again.`}
          </p>
          <Button variant="outline" size="sm" onClick={() => submitQuery(query)}>
            Retry Search
          </Button>
        </Panel>
      );
    }

    if (results.tracks.length === 0) {
      return (
        <Panel className="space-y-3">
          {didYouMean && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-relax-text-secondary">Did you mean:</span>
              <Button variant="outline" size="sm" onClick={() => submitQuery(didYouMean)}>
                {didYouMean}
              </Button>
            </div>
          )}
          <p className="text-sm text-relax-text-secondary">
            No matching {activeCategory} found for &ldquo;{query}&rdquo;.
          </p>
          {sourceFilter !== 'local' && (
            <div className="space-y-3 mt-2">
              <p className="text-xs text-relax-text-muted">
                Zero-Credential Mode: Search directly on YouTube Music or paste any YouTube / YouTube Music song or playlist URL below to play in RELAX.
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://music.youtube.com/search?q=${encodeURIComponent(query)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-relax-border bg-relax-bg-secondary px-3 py-1.5 text-xs text-relax-text hover:bg-relax-hover"
                >
                  Search &ldquo;{query}&rdquo; on YouTube Music <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} official music`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-relax-border bg-relax-bg-secondary px-3 py-1.5 text-xs text-relax-text hover:bg-relax-hover"
                >
                  Search on YouTube <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </Panel>
      );
    }

    const localTracks = results.tracks.filter((t) => t.sourceType === 'local');
    const onlineTracks = results.tracks.filter((t) => t.sourceType === 'stream');

    return (
      <Stack gap="md">
        {activeCategory === 'all' && topResult && (
          <Section title="Top Result">
            <div className="max-w-xs">
              <TrackCard
                track={topResult}
                isPlaying={currentTrack?.id === topResult.id && isPlaying}
                onPlay={selectTrack}
                onPause={togglePlayPause}
              />
            </div>
          </Section>
        )}

        {(activeCategory === 'all' || activeCategory === 'songs') && localTracks.length > 0 && (
          <Section title="Local Songs" action={<Badge variant="outline">Local ({localTracks.length})</Badge>}>
            <ScatteredTrackGrid
              tracks={localTracks}
              renderAction={(track) => <TrackActionsMenu track={track} />}
            />
          </Section>
        )}

        {(activeCategory === 'all' || activeCategory === 'songs') && onlineTracks.length > 0 && (
          <Section title="Online Streaming" action={<Badge variant="outline">Stream ({onlineTracks.length})</Badge>}>
            <ScatteredTrackGrid
              tracks={onlineTracks}
              renderAction={(track) => <TrackActionsMenu track={track} />}
            />
          </Section>
        )}
      </Stack>
    );
  };

  return (
    <Container>
      <Stack gap="lg">
        <h1 className="sr-only">Search</h1>

        {searchHistory.length > 0 && (
          <Section
            title="Recent Searches"
            action={
              <Button variant="ghost" size="sm" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={clearSearchHistory}>
                Clear
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {searchHistory.map((item) => (
                <Button
                  key={item}
                  variant="secondary"
                  size="sm"
                  leftIcon={<History className="h-3.5 w-3.5" />}
                  onClick={() => submitQuery(item)}
                >
                  {item}
                </Button>
              ))}
            </div>
          </Section>
        )}

        <Tabs
          activeId={activeCategory}
          onChange={setActiveCategory}
          items={CATEGORY_TABS.map((tab) => ({
            id: tab.id,
            label: tab.label,
            content: renderCategoryBody(),
          }))}
        />

        {spotifyTracks.length > 0 && (
          <Section
            title="Spotify Catalog Results"
            subtitle={`${spotifyTracks.length} of ${spotifyTotal} results`}
            action={
              spotifyHasMore ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={spotifyLoading}
                  onClick={() => void searchSpotifyCatalog(query, true)}
                >
                  Load More Results
                </Button>
              ) : undefined
            }
          >
            <div className="divide-y divide-relax-border border border-relax-border">
              {spotifyTracks.map((track, idx) => {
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
          </Section>
        )}
      </Stack>
    </Container>
  );
}
