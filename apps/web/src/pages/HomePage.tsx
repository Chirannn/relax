import { useEffect, useState } from 'react';
import { EyeOff, Play, Radio, RefreshCw, Shuffle } from 'lucide-react';
import { toSharedTrack } from '@relax/local-music';
import { Badge, Button, Container, IconButton, Panel, Section, Spinner, Stack } from '@relax/ui';
import { ScatteredTrackGrid } from '../components/media/ScatteredTrackGrid';
import { composeHomeSections } from '../services/homeCompositionService';
import { isNativeMobileRuntime } from '../services/nativeAudioBridge';
import { useAuthStore } from '../store/useAuthStore';
import { useDiscoveryStore } from '../store/useDiscoveryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { playbackController, usePlayerShellStore } from '../store/usePlayerShellStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

export function getGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function extractFirstName(displayName: string | null | undefined): string | null {
  const trimmed = (displayName ?? '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'null' || lower === 'undefined' || lower === 'guest') return null;
  if (trimmed.includes('@') || /^(usr|guest)[_-]/i.test(trimmed)) return null;
  const first = trimmed.split(/\s+/)[0]?.trim() ?? '';
  if (!first || first.includes('@') || /^(usr|guest)[_-]/i.test(first)) return null;
  return first;
}

export function formatPersonalizedGreeting(
  authStatus: string,
  displayName: string | null | undefined,
  date = new Date(),
): string {
  const base = getGreeting(date);
  if (authStatus !== 'authenticated') return base;
  const firstName = extractFirstName(displayName);
  return firstName ? `${base}, ${firstName}` : base;
}

export function HomePage() {
  const authStatus = useAuthStore((s) => s.status);
  const authDisplayName = useAuthStore((s) => s.user?.displayName);
  const [timeGreeting, setTimeGreeting] = useState(() => getGreeting());

  useEffect(() => {
    const refreshGreeting = () => {
      const next = getGreeting();
      setTimeGreeting((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(refreshGreeting, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshGreeting();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', refreshGreeting);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', refreshGreeting);
    };
  }, []);

  const firstName = authStatus === 'authenticated' ? extractFirstName(authDisplayName) : null;
  const greetingText = firstName ? `${timeGreeting}, ${firstName}` : timeGreeting;

  const { homeSections, homeLoading, homeError, activeRadioLabel, loadHomeDiscovery, startRadio, exitRadio, hideTrack } =
    useDiscoveryStore();
  const { tracks: localTracks, init: initLocal } = useLocalMusicStore();
  const { currentTrack, isPlaying, playCollection, playShuffledMix } = usePlayerShellStore();
  const {
    dailyMixes,
    madeForYou,
    weeklyDiscovery,
    personalizedTracks,
    personalizedLoading,
    preferredLanguages,
    favoriteArtists,
    strictLanguageFiltering,
    profile: tasteProfile,
    refreshRecommendations,
    fetchPersonalizedForPreferences,
    hideTrack: hideRecommendedTrack,
  } = useRecommendationStore();

  useEffect(() => {
    void initLocal();
    if (homeSections.length === 0) {
      void loadHomeDiscovery();
    }
    refreshRecommendations();
    if (
      (preferredLanguages.length > 0 || favoriteArtists.length > 0) &&
      personalizedTracks.length === 0
    ) {
      void fetchPersonalizedForPreferences();
    }
  }, [
    initLocal,
    homeSections.length,
    loadHomeDiscovery,
    refreshRecommendations,
    preferredLanguages.length,
    favoriteArtists.length,
    personalizedTracks.length,
    fetchPersonalizedForPreferences,
  ]);

  const recentHistory = playbackController.history.getEntries().slice(0, 8);
  const allDiscoveryTracks = homeSections.flatMap((s) => s.tracks);
  const composed = composeHomeSections({
    recentHistoryTracks: recentHistory.map((e) => e.track),
    madeForYouTracks: madeForYou.map((item) => item.track),
    weeklyDiscoveryTracks: weeklyDiscovery.map((item) => item.track),
    discoverySectionTracks: allDiscoveryTracks,
    preferredLanguages,
    strictLanguageFiltering,
    hiddenTrackIds: tasteProfile.dislikedTrackIds,
    blockedArtistNames: tasteProfile.blockedArtistNames,
  });

  return (
    <Container>
      <Stack gap="lg">
        <header className="relax-vinyl-grooves relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a0a0a] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-relax-text-muted">
              RELAX — Music. Without distractions.
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text break-words">
              {greetingText}
            </h1>
            {(preferredLanguages.length > 0 || favoriteArtists.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {preferredLanguages.map((lang) => (
                  <Badge key={lang} variant="default">
                    {lang}
                  </Badge>
                ))}
                {favoriteArtists.slice(0, 3).map((artist) => (
                  <Badge key={artist} variant="outline">
                    {artist}
                  </Badge>
                ))}
              </div>
            )}
            {currentTrack && (
              <p className="text-xs text-relax-text-secondary pt-1 flex items-center gap-2">
                <span className={`inline-block h-2 w-2 rounded-full ${isPlaying ? 'bg-white animate-pulse' : 'bg-white/40'}`} />
                <span>
                  {isPlaying ? 'Now Playing:' : 'Paused:'}{' '}
                  <strong className="text-white font-medium">{currentTrack.title}</strong>
                </span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {madeForYou.length > 0 && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Play className="h-3.5 w-3.5 fill-current" />}
                  onClick={() => playCollection(madeForYou.map((item) => item.track), 0)}
                >
                  Play Mix
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Shuffle className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const tracks = madeForYou.map((item) => item.track).sort(() => Math.random() - 0.5);
                    playCollection(tracks, 0);
                  }}
                >
                  Shuffle
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${homeLoading || personalizedLoading ? 'animate-spin' : ''}`} />}
              onClick={() => {
                void loadHomeDiscovery();
                void fetchPersonalizedForPreferences();
              }}
            >
              Refresh
            </Button>
            {activeRadioLabel && (
              <Button variant="secondary" size="sm" leftIcon={<Radio className="h-3.5 w-3.5" />} onClick={exitRadio}>
                {activeRadioLabel} (Exit)
              </Button>
            )}
          </div>
        </header>

        {personalizedLoading && personalizedTracks.length === 0 && (
          <Panel className="flex items-center gap-3 py-6 justify-center">
            <Spinner size="sm" />
            <span className="text-sm text-relax-text-secondary">
              Finding songs for {preferredLanguages.join(', ') || 'your preferences'}...
            </span>
          </Panel>
        )}

        {composed.recentlyPlayed.length > 0 && (
          <Section title="Recently Played">
            <ScatteredTrackGrid tracks={composed.recentlyPlayed} />
          </Section>
        )}

        {composed.madeForYou.length > 0 && (
          <Section
            title="Made For You"
            subtitle={
              preferredLanguages.length > 0
                ? `${preferredLanguages.join(' · ')}${favoriteArtists.length > 0 ? ` — ${favoriteArtists.slice(0, 3).join(', ')}` : ''}`
                : undefined
            }
          >
            <ScatteredTrackGrid
              tracks={composed.madeForYou}
              renderAction={(track) => (
                <IconButton
                  aria-label={`Hide ${track.title} from recommendations`}
                  size="sm"
                  onClick={() => hideRecommendedTrack(track.id)}
                  icon={<EyeOff className="h-3.5 w-3.5" />}
                />
              )}
            />
          </Section>
        )}

        {composed.discoverSomethingNew.length > 0 && (
          <Section title="Discover Something New">
            <ScatteredTrackGrid
              tracks={composed.discoverSomethingNew}
              renderAction={(track) => (
                <IconButton
                  aria-label={`Hide ${track.title}`}
                  size="sm"
                  onClick={() => hideRecommendedTrack(track.id)}
                  icon={<EyeOff className="h-3.5 w-3.5" />}
                />
              )}
            />
          </Section>
        )}

        {favoriteArtists.length > 0 && (
          <Section title="Favorite Artists">
            <div className="flex flex-wrap gap-2">
              {favoriteArtists.map((artist) => (
                <Button
                  key={artist}
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => void startRadio('artist', artist)}
                >
                  {artist}
                </Button>
              ))}
            </div>
          </Section>
        )}

        {localTracks.length > 0 && (
          <Section
            title="Local Library"
            action={
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Radio className="h-3.5 w-3.5" />}
                onClick={() => void startRadio('local', 'Library Mix')}
              >
                Local Radio
              </Button>
            }
          >
            <ScatteredTrackGrid tracks={localTracks.slice(0, 5).map((rec) => toSharedTrack(rec))} />
          </Section>
        )}

        {homeLoading ? (
          <Panel className="flex items-center gap-3 py-8 justify-center">
            <Spinner size="md" />
            <span className="text-sm text-relax-text-secondary">Loading new releases...</span>
          </Panel>
        ) : homeError ? (
          <Panel className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-relax-text-secondary">
              Online discovery is currently unavailable ({homeError}). Local discovery remains active.
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadHomeDiscovery(true)}>
              Retry
            </Button>
          </Panel>
        ) : (
          composed.newReleases.length > 0 && (
            <Section title="New Releases">
              <ScatteredTrackGrid
                tracks={composed.newReleases}
                renderAction={(track) => (
                  <IconButton
                    aria-label={`Hide ${track.title}`}
                    size="sm"
                    onClick={() => void hideTrack(track.id)}
                    icon={<EyeOff className="h-3.5 w-3.5" />}
                  />
                )}
              />
            </Section>
          )
        )}

        {dailyMixes.length === 0 && isNativeMobileRuntime() && (personalizedTracks.length > 0 || homeSections.length > 0) && (
          <Section title="Daily Mix">
            <Panel className="border-white/[0.12] bg-[#0B0B0B] p-4 sm:p-5">
              <p className="text-sm font-medium text-relax-text">
                No background-capable Daily Mix tracks available yet
              </p>
              <p className="text-xs text-relax-text-secondary mt-1">
                Foreground-only YouTube tracks are excluded from background Daily Mix on Android. Import local music or play Audius / Internet Archive tracks to build your background Daily Mix.
              </p>
            </Panel>
          </Section>
        )}

        {dailyMixes.length > 0 && (() => {
          const dailyMix = dailyMixes[0];
          const artworks = dailyMix.tracks
            .map((t) => t.artworkUrl ?? t.album?.artworkUrl)
            .filter((u): u is string => Boolean(u))
            .slice(0, 4);
          return (
            <Section title="Daily Mix">
              <Panel className="border-white/[0.12] bg-[#0B0B0B] p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="grid grid-cols-2 grid-rows-2 w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-lg overflow-hidden border border-white/15 bg-black">
                      {artworks.length > 0 ? (
                        [0, 1, 2, 3].map((idx) => {
                          const src = artworks[idx % artworks.length];
                          return (
                            <img
                              key={idx}
                              src={src}
                              alt=""
                              className="w-full h-full object-cover grayscale contrast-125"
                            />
                          );
                        })
                      ) : (
                        <div className="col-span-2 row-span-2 flex items-center justify-center text-white/60">
                          <Shuffle className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-semibold text-relax-text truncate">
                        Daily Mix
                      </h3>
                      <p className="text-xs sm:text-sm text-relax-text-secondary">
                        Made for you
                      </p>
                      <p className="text-xs text-relax-text-muted mt-1">
                        {dailyMix.tracks.length} {dailyMix.tracks.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    className="shrink-0 rounded-full gap-2 self-start sm:self-center"
                    onClick={() => playShuffledMix(dailyMix.tracks)}
                  >
                    <Shuffle className="h-4 w-4" aria-hidden="true" />
                    Play Mix
                  </Button>
                </div>
              </Panel>
            </Section>
          );
        })()}
      </Stack>
    </Container>
  );
}
