import { useEffect } from 'react';
import { EyeOff, Radio } from 'lucide-react';
import { toSharedTrack } from '@relax/local-music';
import { Badge, Button, Container, Grid, IconButton, Panel, Section, Spinner, Stack } from '@relax/ui';
import { ScatteredTrackGrid } from '../components/media/ScatteredTrackGrid';
import { LanguageOnboardingCard } from '../components/onboarding/LanguageOnboardingCard';
import { filterTracksByLanguage } from '../services/languageClassifier';
import { useDiscoveryStore } from '../store/useDiscoveryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { playbackController, usePlayerShellStore } from '../store/usePlayerShellStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage() {
  const { homeSections, homeLoading, homeError, activeRadioLabel, loadHomeDiscovery, startRadio, exitRadio, hideTrack } =
    useDiscoveryStore();
  const { tracks: localTracks, init: initLocal } = useLocalMusicStore();
  const { playCollection } = usePlayerShellStore();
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

  const recentHistory = playbackController.history.getEntries().slice(0, 5);

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              RELAX — Music. Without distractions.
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text mt-1">
              {getGreeting()}
            </h1>
          </div>
          {activeRadioLabel && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" leftIcon={<Radio className="h-3.5 w-3.5" />} onClick={exitRadio}>
                {activeRadioLabel} (Exit)
              </Button>
            </div>
          )}
        </header>

        <LanguageOnboardingCard />

        {personalizedLoading && personalizedTracks.length === 0 && (
          <Panel className="flex items-center gap-3 py-6 justify-center">
            <Spinner size="sm" />
            <span className="text-sm text-relax-text-secondary">
              Finding songs for {preferredLanguages.join(', ') || 'your preferences'}...
            </span>
          </Panel>
        )}

        {madeForYou.length > 0 && (
          <Section
            title="Recommended For You"
            subtitle={
              preferredLanguages.length > 0
                ? `Curated for ${preferredLanguages.join(', ')}${favoriteArtists.length > 0 ? ` · ${favoriteArtists.slice(0, 3).join(', ')}` : ''}`
                : 'Personalized from your taste profile'
            }
            action={<Badge variant="outline">For You</Badge>}
          >
            <ScatteredTrackGrid
              tracks={madeForYou.slice(0, 6).map((item) => item.track)}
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

        {recentHistory.length > 0 && (
          <Section title="Recently Played" subtitle="Tracks from your current session">
            <ScatteredTrackGrid tracks={recentHistory.map((entry) => entry.track)} />
          </Section>
        )}

        {localTracks.length > 0 && (
          <Section
            title="From Your Local Library"
            subtitle="Offline-ready music stored on your device"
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
            <ScatteredTrackGrid tracks={localTracks.slice(0, 6).map((rec) => toSharedTrack(rec))} />
          </Section>
        )}

        {homeLoading ? (
          <Panel className="flex items-center gap-3 py-8 justify-center">
            <Spinner size="md" />
            <span className="text-sm text-relax-text-secondary">Loading discovery feeds...</span>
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
          homeSections.map((sec) => {
            const visibleTracks = strictLanguageFiltering && preferredLanguages.length > 0
              ? filterTracksByLanguage(
                  sec.tracks,
                  preferredLanguages,
                  true,
                  tasteProfile.dislikedTrackIds,
                  tasteProfile.blockedArtistNames,
                )
              : sec.tracks;
            if (visibleTracks.length === 0 && preferredLanguages.length > 0) return null;
            return (
              <Section
                key={sec.id}
                title={sec.title}
                subtitle={sec.description}
                action={<Badge variant="outline">{sec.source}</Badge>}
              >
                {visibleTracks.length === 0 ? (
                  <Panel className="text-sm text-relax-text-secondary">
                    {sec.error ?? 'No tracks currently available in this feed.'}
                  </Panel>
                ) : (
                  <ScatteredTrackGrid
                    tracks={visibleTracks.slice(0, 6)}
                    renderAction={(track) => (
                      <IconButton
                        aria-label={`Hide ${track.title}`}
                        size="sm"
                        onClick={() => void hideTrack(track.id)}
                        icon={<EyeOff className="h-3.5 w-3.5" />}
                      />
                    )}
                  />
                )}
              </Section>
            );
          })
        )}

        {dailyMixes.length > 0 && (
          <Section
            title="Your Daily Mixes"
            subtitle="Personalized monochrome mixes built from your listening profile"
            action={<Badge variant="outline">Algorithmic</Badge>}
          >
            <Grid cols={3} gap="md">
              {dailyMixes.map((mix) => (
                <Panel key={mix.id} className="space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-relax-text">{mix.title}</h3>
                      {mix.isOfflineCapable && <Badge variant="outline">Offline</Badge>}
                    </div>
                    <p className="text-xs text-relax-text-secondary mt-1">{mix.subtitle}</p>
                    <p className="text-[11px] text-relax-text-muted mt-1">{mix.explanation}</p>
                  </div>
                  <div className="pt-2 flex items-center justify-between">
                    <span className="text-xs text-relax-text-muted">{mix.tracks.length} tracks</span>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => playCollection(mix.tracks, 0)}
                    >
                      Play Mix
                    </Button>
                  </div>
                </Panel>
              ))}
            </Grid>
          </Section>
        )}

        {weeklyDiscovery.length > 0 && (
          <Section
            title="Discover This Week"
            subtitle="Unfamiliar tracks tailored to your preferred genres and artists"
            action={<Badge variant="outline">Weekly Discovery</Badge>}
          >
            <ScatteredTrackGrid tracks={weeklyDiscovery.slice(0, 5).map((item) => item.track)} />
          </Section>
        )}
      </Stack>
    </Container>
  );
}
