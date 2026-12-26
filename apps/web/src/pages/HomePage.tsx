import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, EyeOff, FolderOpen, Heart, ListMusic, Radio, RefreshCw, Search } from 'lucide-react';
import { toSharedTrack } from '@relax/local-music';
import { Badge, Button, Container, Grid, IconButton, Panel, Section, Spinner, Stack, TrackCard, TrackRow } from '@relax/ui';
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
  const navigate = useNavigate();
  const { homeSections, homeLoading, homeError, activeRadioLabel, loadHomeDiscovery, startRadio, exitRadio, hideTrack } =
    useDiscoveryStore();
  const { tracks: localTracks, init: initLocal } = useLocalMusicStore();
  const { currentTrack, isPlaying, selectTrack, togglePlayPause, playCollection } = usePlayerShellStore();
  const {
    dailyMixes,
    madeForYou,
    weeklyDiscovery,
    refreshRecommendations,
    hideTrack: hideRecommendedTrack,
  } = useRecommendationStore();

  useEffect(() => {
    void initLocal();
    if (homeSections.length === 0) {
      void loadHomeDiscovery();
    }
    refreshRecommendations();
  }, [initLocal, homeSections.length, loadHomeDiscovery, refreshRecommendations]);

  const recentHistory = playbackController.history.getEntries().slice(0, 5);

  const quickShortcuts = [
    { label: 'Liked Songs', path: '/library/liked', icon: Heart },
    { label: 'Local Music', path: '/library/local', icon: FolderOpen },
    { label: 'Playlists', path: '/library/playlists', icon: ListMusic },
    { label: 'Explore Music', path: '/explore', icon: Compass },
  ] as const;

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
          <div className="flex flex-wrap gap-2">
            {activeRadioLabel && (
              <Button variant="secondary" size="sm" leftIcon={<Radio className="h-3.5 w-3.5" />} onClick={exitRadio}>
                {activeRadioLabel} (Exit)
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadHomeDiscovery(true)}
            >
              Refresh
            </Button>
            <Button variant="outline" size="sm" leftIcon={<Search className="h-3.5 w-3.5" />} onClick={() => navigate('/search')}>
              Search
            </Button>
            <Button variant="primary" size="sm" leftIcon={<FolderOpen className="h-3.5 w-3.5" />} onClick={() => navigate('/library/local')}>
              Local Music
            </Button>
          </div>
        </header>

        <Section title="Quick Access">
          <Grid cols={4} gap="md">
            {quickShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="flex items-center gap-3 p-4 bg-relax-bg-secondary border border-relax-border hover:bg-relax-surface hover:border-relax-border-secondary transition-colors text-left relax-focus-ring"
                >
                  <div className="h-10 w-10 bg-relax-surface border border-relax-border flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4 text-relax-text" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-medium text-relax-text truncate">{item.label}</span>
                </button>
              );
            })}
          </Grid>
        </Section>

        {recentHistory.length > 0 && (
          <Section title="Recently Played" subtitle="Tracks from your current session">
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
                  />
                );
              })}
            </div>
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
            <Grid cols={4} gap="md">
              {localTracks.slice(0, 4).map((rec) => {
                const shared = toSharedTrack(rec);
                const isCurrent = currentTrack?.id === shared.id;
                return (
                  <TrackCard
                    key={shared.id}
                    track={shared}
                    isPlaying={isCurrent && isPlaying}
                    onPlay={selectTrack}
                    onPause={togglePlayPause}
                  />
                );
              })}
            </Grid>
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
          homeSections.map((sec) => (
            <Section
              key={sec.id}
              title={sec.title}
              subtitle={sec.description}
              action={<Badge variant="outline">{sec.source}</Badge>}
            >
              {sec.tracks.length === 0 ? (
                <Panel className="text-sm text-relax-text-secondary">
                  {sec.error ?? 'No tracks currently available in this feed.'}
                </Panel>
              ) : (
                <div className="divide-y divide-relax-border border border-relax-border">
                  {sec.tracks.slice(0, 6).map((track, idx) => {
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
                        actions={
                          <IconButton
                            aria-label={`Hide ${track.title}`}
                            size="sm"
                            onClick={() => void hideTrack(track.id)}
                            icon={<EyeOff className="h-3.5 w-3.5" />}
                          />
                        }
                      />
                    );
                  })}
                </div>
              )}
            </Section>
          ))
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

        {madeForYou.length > 0 && (
          <Section
            title="Made for You"
            subtitle="Hybrid recommendations ranked from your taste profile"
            action={<Badge variant="outline">Personalized</Badge>}
          >
            <div className="divide-y divide-relax-border border border-relax-border">
              {madeForYou.slice(0, 6).map((item, idx) => {
                const isCurrent = currentTrack?.id === item.track.id;
                return (
                  <TrackRow
                    key={item.track.id}
                    track={item.track}
                    index={idx}
                    isActive={isCurrent}
                    isPlaying={isCurrent && isPlaying}
                    onPlay={selectTrack}
                    onPause={togglePlayPause}
                    actions={
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="hidden sm:inline-flex">
                          {item.explanation}
                        </Badge>
                        <IconButton
                          aria-label={`Not interested in ${item.track.title}`}
                          size="sm"
                          onClick={() => hideRecommendedTrack(item.track.id)}
                          icon={<EyeOff className="h-3.5 w-3.5" />}
                        />
                      </div>
                    }
                  />
                );
              })}
            </div>
          </Section>
        )}

        {weeklyDiscovery.length > 0 && (
          <Section
            title="Discover This Week"
            subtitle="Unfamiliar tracks tailored to your preferred genres and artists"
            action={<Badge variant="outline">Weekly Discovery</Badge>}
          >
            <div className="divide-y divide-relax-border border border-relax-border">
              {weeklyDiscovery.slice(0, 5).map((item, idx) => {
                const isCurrent = currentTrack?.id === item.track.id;
                return (
                  <TrackRow
                    key={item.track.id}
                    track={item.track}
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
