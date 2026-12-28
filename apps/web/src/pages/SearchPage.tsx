import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, Trash2 } from 'lucide-react';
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
} from '@relax/ui';
import { TrackActionsMenu } from '../components/library/TrackActionsMenu';
import { ScatteredTrackGrid } from '../components/media/ScatteredTrackGrid';
import { catalogService } from '../services/catalogService';
import { useAppShellStore } from '../store/useAppShellStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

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

  const { searchHistory, addSearchHistory, clearSearchHistory, sourceFilter, setSourceFilter } = useAppShellStore();
  const { currentTrack, isPlaying, selectTrack, togglePlayPause } = usePlayerShellStore();
  useEffect(() => {
    const qParam = searchParams.get('q') ?? '';
    setQuery(qParam);
    if (!qParam.trim()) {
      setLoading(false);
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
            No matching {activeCategory === 'all' ? 'tracks' : activeCategory} found for &ldquo;{query}&rdquo;.
          </p>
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
          <Section title="YouTube" action={<Badge variant="outline">Stream ({onlineTracks.length})</Badge>}>
            <ScatteredTrackGrid
              tracks={onlineTracks}
              providerNames={{ youtube: 'YouTube' }}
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
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="search-provider" className="text-sm">Music source</label>
          <select id="search-provider" className="max-w-full rounded-lg border border-white/20 bg-black px-3 py-2 text-sm text-white"
            value={sourceFilter}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'all' || value === 'local' || value === 'online') {
                setSourceFilter(value);
                setActiveCategory('all');
              }
            }}>
            <option value="all">YouTube + local</option>
            <option value="local">Local only</option>
            <option value="online">YouTube only</option>
          </select>
        </div>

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

      </Stack>
    </Container>
  );
}
