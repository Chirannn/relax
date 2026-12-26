import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, RotateCcw, Search, Upload } from 'lucide-react';
import { Badge, Button, Divider, Input } from '@relax/ui';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { LyricsEditorModal } from './LyricsEditorModal';

export function LyricsPanel({ fullScreen = false }: { fullScreen?: boolean }) {
  const { currentTrack, seek } = usePlayerShellStore();
  const {
    status,
    document: doc,
    capabilities,
    preferences,
    displayMode,
    activeLineIndex,
    activeWordIndex,
    searchResults,
    error,
    setDisplayMode,
    adjustTimingOffset,
    resetTimingOffset,
    importLrcForTrack,
    restoreAutomaticLyrics,
    searchAlternativeLyrics,
    selectCandidate,
    loadForTrack,
  } = useLyricsStore();

  const [manualScrollPaused, setManualScrollPaused] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (currentTrack && doc?.trackId !== currentTrack.id) {
      void loadForTrack(currentTrack);
    }
  }, [currentTrack, doc?.trackId, loadForTrack]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!preferences.autoScroll || manualScrollPaused || !activeLineRef.current) return;
    activeLineRef.current.scrollIntoView?.({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeLineIndex, preferences.autoScroll, manualScrollPaused]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentTrack) return;
    const text = await file.text();
    importLrcForTrack(currentTrack.id, text, true);
    e.target.value = '';
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTrack || !searchQuery.trim()) return;
    await searchAlternativeLyrics(searchQuery.trim(), currentTrack);
  };

  if (!currentTrack) {
    return (
      <div className="p-6 text-center text-sm text-relax-text-secondary">
        Select a track to view synchronized lyrics.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 space-y-3">
      {/* Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-relax-text truncate">{currentTrack.title}</span>
          {doc && (
            <Badge variant="outline">
              {doc.syncType === 'word'
                ? 'Word Sync'
                : doc.syncType === 'line'
                  ? 'Synced'
                  : 'Plain'}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant={showAdvanced ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setShowAdvanced((v) => !v)}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          >
            Advanced
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".lrc,.txt,.vtt"
            className="hidden"
            onChange={(e) => void handleFileImport(e)}
          />
        </div>
      </div>

      {/* Contextual Advanced Lyrics Controls (Hidden during normal listening) */}
      {showAdvanced && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery(`${currentTrack.title} ${currentTrack.artists[0]?.name ?? ''}`.trim());
                setSearchOpen((v) => !v);
              }}
              leftIcon={<Search className="h-3.5 w-3.5" />}
            >
              Match
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Import LRC
            </Button>
            {(!doc || doc.isEditable) && (
              <Button variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
                Edit
              </Button>
            )}
          </div>
          {doc && capabilities.timingAdjustment && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
              <div className="flex items-center gap-1">
                {(['compact', 'standard', 'plain'] as const).map((m) => (
                  <Button
                    key={m}
                    variant={displayMode === m ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => setDisplayMode(m)}
                  >
                    {m.charAt(0).toUpperCase() + m.slice(1)}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-relax-text-muted mr-1">
                  Offset: {doc.timingOffsetMs > 0 ? `+${doc.timingOffsetMs}` : doc.timingOffsetMs}ms
                </span>
                <Button variant="outline" size="sm" onClick={() => adjustTimingOffset(-500)}>
                  -0.5s
                </Button>
                <Button variant="outline" size="sm" onClick={() => adjustTimingOffset(-100)}>
                  -100ms
                </Button>
                <Button variant="ghost" size="sm" onClick={resetTimingOffset} aria-label="Reset timing offset">
                  <RotateCcw className="h-3 w-3" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => adjustTimingOffset(100)}>
                  +100ms
                </Button>
                <Button variant="outline" size="sm" onClick={() => adjustTimingOffset(500)}>
                  +0.5s
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Search Picker */}
      {searchOpen && (
        <div className="border border-relax-border p-3 space-y-2 shrink-0">
          <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
            <Input
              aria-label="Search alternative lyrics"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or artist..."
            />
            <Button type="submit" variant="primary" size="sm">
              Search
            </Button>
            {doc?.sourceType === 'user_custom' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void restoreAutomaticLyrics(currentTrack)}
              >
                Restore Auto
              </Button>
            )}
          </form>
          {searchResults.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1">
              {searchResults.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    selectCandidate(cand);
                    setSearchOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 border border-relax-border hover:bg-relax-hover text-xs flex justify-between items-center"
                >
                  <span className="truncate text-relax-text">
                    {cand.title} — {cand.artistName}
                  </span>
                  <span className="text-relax-text-muted shrink-0 ml-2">
                    {cand.syncType} · {Math.round(cand.matchConfidence * 100)}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual scroll resume banner */}
      {manualScrollPaused && capabilities.lineSync && (
        <div className="flex justify-center shrink-0">
          <Button variant="outline" size="sm" onClick={() => setManualScrollPaused(false)}>
            Return to current lyric
          </Button>
        </div>
      )}

      {/* Main Lyrics Viewport */}
      <div
        ref={containerRef}
        onWheel={() => setManualScrollPaused(true)}
        onTouchMove={() => setManualScrollPaused(true)}
        className="flex-1 overflow-y-auto px-2 py-4 space-y-3"
      >
        {status === 'loading' && (
          <p className="text-sm text-relax-text-secondary text-center py-8">Loading lyrics...</p>
        )}
        {status === 'instrumental' && (
          <p className="text-sm text-relax-text-secondary text-center py-8">
            Instrumental track — no vocals detected.
          </p>
        )}
        {status === 'unavailable' && (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-relax-text-secondary">
              Lyrics are unavailable for this track.
            </p>
            <Button variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
              Add Local Lyrics
            </Button>
          </div>
        )}
        {status === 'error' && (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-relax-text-secondary">{error ?? 'Lyrics retrieval failed.'}</p>
            <Button variant="outline" size="sm" onClick={() => void loadForTrack(currentTrack)}>
              Retry
            </Button>
          </div>
        )}

        {status === 'loaded' && doc && displayMode === 'compact' && (
          <div className="py-8 text-center space-y-4">
            <p dir="auto" className="text-xl font-semibold text-relax-text">
              {activeLineIndex >= 0 ? doc.lines[activeLineIndex]?.text : '♪'}
            </p>
            {activeLineIndex + 1 < doc.lines.length && (
              <p dir="auto" className="text-sm text-relax-text-secondary">
                {doc.lines[activeLineIndex + 1]?.text}
              </p>
            )}
          </div>
        )}

        {status === 'loaded' &&
          doc &&
          displayMode !== 'compact' &&
          doc.lines.map((line, idx) => {
            const isActive = displayMode !== 'plain' && idx === activeLineIndex;
            const isPast = displayMode !== 'plain' && activeLineIndex >= 0 && idx < activeLineIndex;
            const clickable = capabilities.clickToSeek && line.startMs !== null;

            return (
              <button
                key={line.id}
                ref={isActive ? activeLineRef : undefined}
                type="button"
                disabled={!clickable}
                dir="auto"
                onClick={() => {
                  if (line.startMs !== null) {
                    seek(Math.max(0, line.startMs + doc.timingOffsetMs));
                    setManualScrollPaused(false);
                  }
                }}
                className={`block w-full ${fullScreen ? 'text-center' : 'text-left'} transition-colors px-2 py-1 rounded ${
                  isActive
                    ? fullScreen
                      ? 'text-2xl sm:text-3xl font-bold text-[#FFFFFF]'
                      : 'text-lg font-semibold text-[#FFFFFF]'
                    : isPast
                      ? 'text-sm text-[#686868]'
                      : 'text-base text-[#A0A0A0]'
                } ${clickable ? 'hover:text-[#FFFFFF] cursor-pointer' : 'cursor-default'}`}
              >
                {line.words && line.words.length > 0 && isActive && preferences.wordHighlight ? (
                  <span>
                    {line.words.map((w, wIdx) => (
                      <span
                        key={`${line.id}-w-${wIdx}`}
                        className={wIdx <= activeWordIndex ? 'text-[#FFFFFF] underline decoration-1 underline-offset-4' : 'text-[#A0A0A0]'}
                      >
                        {w.text}
                      </span>
                    ))}
                  </span>
                ) : (
                  line.text || '♪'
                )}
              </button>
            );
          })}
      </div>

      {/* Attribution Footer */}
      {doc?.attribution && (
        <>
          <Divider />
          <p className="text-[11px] text-relax-text-muted shrink-0">{doc.attribution}</p>
        </>
      )}

      {editorOpen && currentTrack && (
        <LyricsEditorModal
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          trackId={currentTrack.id}
        />
      )}
    </div>
  );
}
