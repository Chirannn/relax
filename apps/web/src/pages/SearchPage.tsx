import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, History, Play, Trash2 } from 'lucide-react';
import type { SearchResults, Track } from '@relax/shared-types';
import { toSharedTrack } from '@relax/local-music';
import {
  Badge,
  Button,
  Container,
  Input,
  Panel,
  SearchInput,
  Section,
  Spinner,
  Stack,
  Tabs,
  Toggle,
  TrackCard,
  TrackRow,
} from '@relax/ui';
import { TrackActionsMenu } from '../components/library/TrackActionsMenu';
import { catalogService } from '../services/catalogService';
import { buildAutocompleteSuggestions } from '../services/searchEngine';
import { useAppShellStore } from '../store/useAppShellStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';
import { useSpotifyStore } from '../store/useSpotifyStore';
import { streamingApiClient } from '../store/useStreamingStore';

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
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'online'>('all');
  const [historyDisabled, setHistoryDisabled] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerConnected, setProviderConnected] = useState<boolean>(false);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [topResult, setTopResult] = useState<Track | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);

  const { searchHistory, addSearchHistory, clearSearchHistory } = useAppShellStore();
  const { tracks: localRecords } = useLocalMusicStore();
  const { playlists } = useLibraryStore();
  const { currentTrack, isPlaying, selectTrack, togglePlayPause, setFullPlayerOpen } = usePlayerShellStore();
  const [ytUrlInput, setYtUrlInput] = useState('');
  const [ytImportError, setYtImportError] = useState<string | null>(null);
  const [ytImporting, setYtImporting] = useState(false);

  const handleImportYouTubeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = ytUrlInput.trim();
    if (!raw) return;
    setYtImporting(true);
    setYtImportError(null);
    try {
      const res = await streamingApiClient.importYouTubeUrl(raw);
      selectTrack(res.track);
      setFullPlayerOpen(true);
      setYtUrlInput('');
    } catch (err) {
      setYtImportError(err instanceof Error ? err.message : 'Unable to import YouTube URL');
    } finally {
      setYtImporting(false);
    }
  };
  const {
    searchTracks: spotifyTracks,
    searchTotal: spotifyTotal,
    searchHasMore: spotifyHasMore,
    loading: spotifyLoading,
    searchCatalog: searchSpotifyCatalog,
  } = useSpotifyStore();

  const suggestions = useMemo(() => {
    const localShared = localRecords.map((r) => toSharedTrack(r));
    return buildAutocompleteSuggestions(
      query,
      {
        recentSearches: historyDisabled ? [] : searchHistory,
        tracks: localShared,
        artists: localShared.flatMap((t) => t.artists),
        albums: localShared.map((t) => t.album).filter((a): a is NonNullable<typeof a> => Boolean(a)),
        playlists,
      },
      8
    );
  }, [query, historyDisabled, searchHistory, localRecords, playlists]);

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
          if (!historyDisabled) {
            addSearchHistory(qParam);
          }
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
  }, [searchParams, sourceFilter, historyDisabled, addSearchHistory]);

  const submitQuery = (q: string) => {
    const trimmed = q.trim();
    setShowSuggestions(false);
    setActiveSuggestionIdx(-1);
    setSearchParams(trimmed ? { q: trimmed } : {});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuery(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;
    if (e.key === 'Escape') {
      setShowSuggestions(false);
      setActiveSuggestionIdx(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
      e.preventDefault();
      const chosen = suggestions[activeSuggestionIdx];
      setQuery(chosen);
      submitQuery(chosen);
    }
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
      return (
        <Panel className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-relax-text">No Search Sources Connected</p>
            <Badge variant="outline">Offline / No Backend</Badge>
          </div>
          <p className="text-sm text-relax-text-secondary">
            No results for &ldquo;{query}&rdquo;. Import local music in Your Library or start the backend for online streaming search.
          </p>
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
            <div className="divide-y divide-relax-border border border-relax-border">
              {localTracks.map((track, idx) => {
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
          </Section>
        )}

        {(activeCategory === 'all' || activeCategory === 'songs') && onlineTracks.length > 0 && (
          <Section title="Online Streaming" action={<Badge variant="outline">Stream ({onlineTracks.length})</Badge>}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {onlineTracks.map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <TrackCard
                    key={track.id}
                    track={track}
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
    );
  };

  return (
    <Container>
      <Stack gap="lg">
        <header className="space-y-4 border-b border-relax-border pb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text">Search</h1>
            <Toggle
              checked={historyDisabled}
              onChange={setHistoryDisabled}
              label="Private search (disable history)"
            />
          </div>

          <div className="relative max-w-2xl" onKeyDown={handleKeyDown}>
            <form onSubmit={handleSubmit} className="flex gap-2">
              <SearchInput
                value={query}
                onValueChange={(v) => {
                  setQuery(v);
                  setShowSuggestions(true);
                  setActiveSuggestionIdx(-1);
                }}
                onFocus={() => setShowSuggestions(true)}
                onClear={() => submitQuery('')}
                placeholder="Search songs, albums, artists, playlists, or artist:&quot;...&quot; (Ctrl+K)"
                aria-label="Global search"
              />
              <Button type="submit" variant="primary" leftIcon={<Play className="h-3.5 w-3.5 hidden" />}>
                Search
              </Button>
            </form>

            {showSuggestions && query.trim().length > 0 && suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 mt-1 z-30 bg-relax-surface border border-relax-border divide-y divide-relax-border"
              >
                {suggestions.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    role="option"
                    aria-selected={idx === activeSuggestionIdx}
                    onClick={() => {
                      setQuery(item);
                      submitQuery(item);
                    }}
                    className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                      idx === activeSuggestionIdx
                        ? 'bg-relax-hover text-relax-text'
                        : 'text-relax-text-secondary hover:bg-relax-hover hover:text-relax-text'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {(['all', 'local', 'online'] as const).map((src) => (
              <Button
                key={src}
                variant={sourceFilter === src ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setSourceFilter(src)}
              >
                {src === 'all' ? 'All Sources' : src === 'local' ? 'Local Only' : 'Online Only'}
              </Button>
            ))}
          </div>
        </header>

        <Panel className="space-y-2">
          <form onSubmit={(e) => void handleImportYouTubeUrl(e)} className="flex flex-col sm:flex-row gap-2">
            <Input
              value={ytUrlInput}
              onChange={(e) => setYtUrlInput(e.target.value)}
              placeholder="Paste YouTube or YouTube Music song / playlist URL to play..."
              aria-label="YouTube URL import"
              className="flex-1"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={ytImporting || !ytUrlInput.trim()}>
              {ytImporting ? 'Importing...' : 'Play YouTube URL'}
            </Button>
          </form>
          {ytImportError && <p className="text-xs text-relax-text-muted">{ytImportError}</p>}
        </Panel>

        {!historyDisabled && searchHistory.length > 0 && (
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
