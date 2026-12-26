import { useEffect, useState } from 'react';
import type { StreamingQuality } from '@relax/shared-types';
import { Badge, Button, Container, Divider, Modal, Panel, Select, Stack, Tabs, Toggle } from '@relax/ui';
import { useAppShellStore } from '../store/useAppShellStore';
import { useDiscoveryStore } from '../store/useDiscoveryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { useRecommendationStore } from '../store/useRecommendationStore';
import { SUPPORTED_MUSIC_LANGUAGES } from '../services/languageClassifier';
import { useStreamingStore } from '../store/useStreamingStore';
import {
  AccountSettingsSection,
  PrivacySettingsSection,
} from '../components/settings/AccountSettingsSection';
import { AudioSettingsSection } from '../components/audio/AudioSettingsSection';
import { usePlatformStore } from '../store/usePlatformStore';
import { useSpotifyStore } from '../store/useSpotifyStore';

const SETTINGS_SECTIONS = [
  { id: 'account', label: 'Account', phase: 'Phase 10', summary: 'User registration, authentication, profile, and connected accounts.' },
  { id: 'music-prefs', label: 'Music Preferences', phase: 'Personalization', summary: 'Preferred languages, primary language, favorite artists, genres, and strict filtering.' },
  { id: 'discovery', label: 'Discovery', phase: 'Phase 07', summary: 'Discovery preferences, hidden items, and feedback reset.' },
  { id: 'online', label: 'Online Music', phase: 'Phase 06', summary: 'Authorized streaming providers, quality, data saver, and catalog cache.' },
  { id: 'local', label: 'Local Music', phase: 'Phase 05', summary: 'Manage local scanning preferences and indexed storage.' },
  { id: 'playback', label: 'Playback', phase: 'Phase 04', summary: 'Playback engine, persistence, and media session preferences.' },
  { id: 'audio', label: 'Audio', phase: 'Phase 11', summary: 'Equalizer, presets, normalization, playback speed, and output device selection.' },
  { id: 'appearance', label: 'Appearance', phase: 'Phase 02', summary: 'Strict RELAX monochrome black-and-white theme is active.' },
  { id: 'notifications', label: 'Notifications', phase: 'Phase 14 / 18', summary: 'Desktop, mobile, and social notification preferences.' },
  { id: 'privacy', label: 'Privacy', phase: 'Phase 10 / 14', summary: 'Listening activity visibility and profile privacy controls.' },
  { id: 'devices', label: 'Devices', phase: 'Phase 17', summary: 'Cross-device registration, active playback sessions, and sync state.' },
  { id: 'platform', label: 'Platform & Native', phase: 'Phase 18', summary: 'Detected OS/runtime, native capabilities, power mode, and audio routing.' },
  { id: 'about', label: 'About RELAX', phase: 'Phase 01–06', summary: 'Application version, architecture status, and backend connectivity.' },
] as const;

export function SettingsPage() {
  const [activeSection, setActiveSection] = useState<string>('about');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmResetPrefsOpen, setConfirmResetPrefsOpen] = useState(false);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  const { backendHealth, backendError } = useAppShellStore();
  const { preferences: discoveryPrefs, updatePreferences: updateDiscoveryPrefs, resetPreferences: resetDiscoveryPrefs } =
    useDiscoveryStore();
  const {
    profile: tasteProfile,
    autoplayEnabled,
    preferredLanguages,
    favoriteArtists,
    preferredGenres,
    strictLanguageFiltering,
    setPreferredLanguages,
    setFavoriteArtists,
    setStrictLanguageFiltering,
    fetchPersonalizedForPreferences,
    resetMusicPreferences,
    setPersonalizationEnabled,
    setExplorationMode,
    setAutoplayEnabled,
    resetTasteProfile,
  } = useRecommendationStore();
  const { stats, recursiveScan, setRecursiveScan, clearIndex } = useLocalMusicStore();
  const {
    environment: platformEnv,
    capabilities: platformCaps,
    powerMode,
    pauseOnHeadphoneDisconnect,
    setPowerMode,
    setPauseOnHeadphoneDisconnect,
  } = usePlatformStore();
  const {
    status: spotifyStatus,
    refreshStatus: refreshSpotifyStatus,
    startOAuthLogin: startSpotifyOAuth,
    disconnectAccount: disconnectSpotify,
  } = useSpotifyStore();

  useEffect(() => {
    void refreshSpotifyStatus();
  }, [refreshSpotifyStatus]);
  const {
    providers,
    providersError,
    preferredQuality,
    dataSaver,
    fallbackEnabled,
    fetchProviders,
    toggleProvider,
    checkHealth,
    setPreferredQuality,
    setDataSaver,
    setFallbackEnabled,
    clearCache,
  } = useStreamingStore();

  useEffect(() => {
    if (activeSection === 'online' && providers.length === 0) {
      void fetchProviders();
    }
  }, [activeSection, providers.length, fetchProviders]);

  return (
    <Container>
      <Stack gap="lg">
        <header className="border-b border-relax-border pb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text">Settings</h1>
          <p className="text-sm text-relax-text-secondary mt-1">
            Configure RELAX preferences and inspect system status.
          </p>
        </header>

        <Tabs
          activeId={activeSection}
          onChange={setActiveSection}
          items={SETTINGS_SECTIONS.map((sec) => ({
            id: sec.id,
            label: sec.label,
            content: (
              <Panel className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-relax-text">{sec.label}</h2>
                  <Badge variant="outline">{sec.phase}</Badge>
                </div>
                <p className="text-sm text-relax-text-secondary">{sec.summary}</p>

                {sec.id === 'account' && <AccountSettingsSection />}

                {sec.id === 'music-prefs' && (
                  <>
                    <Divider />
                    <div className="space-y-4 text-sm">
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                          Preferred Languages (First = Primary)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {SUPPORTED_MUSIC_LANGUAGES.map((lang) => {
                            const idx = preferredLanguages.indexOf(lang);
                            const selected = idx !== -1;
                            return (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => {
                                  const next = selected
                                    ? preferredLanguages.filter((l) => l !== lang)
                                    : [...preferredLanguages, lang];
                                  setPreferredLanguages(next);
                                  void fetchPersonalizedForPreferences();
                                }}
                                className={`rounded-full px-3 py-1 text-xs border transition-colors ${
                                  selected
                                    ? 'bg-white text-black border-white font-medium'
                                    : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.12] hover:text-white'
                                }`}
                              >
                                {lang}{idx === 0 ? ' (Primary)' : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Toggle
                        checked={strictLanguageFiltering}
                        onChange={(strict) => {
                          setStrictLanguageFiltering(strict);
                          void fetchPersonalizedForPreferences();
                        }}
                        label="Strict language filtering"
                      />

                      <div className="space-y-1">
                        <p className="text-xs text-relax-text-muted">
                          Favorite Artists: {favoriteArtists.length > 0 ? favoriteArtists.join(', ') : 'None selected'}
                        </p>
                        {favoriteArtists.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {favoriteArtists.map((artist) => (
                              <button
                                key={artist}
                                type="button"
                                onClick={() => {
                                  setFavoriteArtists(favoriteArtists.filter((a) => a !== artist));
                                  void fetchPersonalizedForPreferences();
                                }}
                                className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-xs text-white"
                              >
                                {artist} ×
                              </button>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-relax-text-muted pt-1">
                          Favorite Genres: {preferredGenres.length > 0 ? preferredGenres.join(', ') : 'None selected'}
                        </p>
                      </div>

                      <div className="pt-2">
                        {!confirmResetPrefsOpen ? (
                          <Button variant="outline" size="sm" onClick={() => setConfirmResetPrefsOpen(true)}>
                            Reset Music Preferences
                          </Button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                resetMusicPreferences();
                                setConfirmResetPrefsOpen(false);
                              }}
                            >
                              Confirm Reset
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setConfirmResetPrefsOpen(false)}>
                              Cancel
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {sec.id === 'privacy' && <PrivacySettingsSection />}

                {sec.id === 'audio' && <AudioSettingsSection />}

                {sec.id === 'discovery' && (
                  <>
                    <Divider />
                    <div className="space-y-4 text-sm">
                      <Toggle
                        checked={discoveryPrefs.allowExplicit}
                        onChange={(allowExplicit) =>
                          void updateDiscoveryPrefs({ ...discoveryPrefs, allowExplicit })
                        }
                        label="Allow explicit tracks in discovery"
                      />
                      <Toggle
                        checked={discoveryPrefs.localDiscovery}
                        onChange={(localDiscovery) =>
                          void updateDiscoveryPrefs({ ...discoveryPrefs, localDiscovery })
                        }
                        label="Include local library in discovery"
                      />
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Hidden Tracks</span>
                        <span className="text-relax-text font-medium">{discoveryPrefs.hiddenTrackIds.length}</span>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => void resetDiscoveryPrefs()}>
                        Reset Discovery Preferences
                      </Button>
                      <Divider />
                      <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                        Personalization & Recommendations (Phase 13)
                      </p>
                      <Toggle
                        checked={tasteProfile.personalizationEnabled}
                        onChange={setPersonalizationEnabled}
                        label="Enable personalized recommendations and taste profile"
                      />
                      <Toggle
                        checked={autoplayEnabled}
                        onChange={setAutoplayEnabled}
                        label="Intelligent Autoplay when queue finishes"
                      />
                      <Select
                        label="Discovery Exploration Mode"
                        value={tasteProfile.explorationMode}
                        onChange={(e) => setExplorationMode(e.target.value as typeof tasteProfile.explorationMode)}
                        options={[
                          { value: 'familiar', label: 'Familiar Music' },
                          { value: 'balanced', label: 'Balanced (70% Familiar / 30% New)' },
                          { value: 'explore_more', label: 'Explore More' },
                          { value: 'discover_new', label: 'Discover New Artists' },
                        ]}
                      />
                      <div className="flex justify-between text-xs">
                        <span className="text-relax-text-secondary">Top Inferred Artists</span>
                        <span className="text-relax-text">
                          {Object.keys(tasteProfile.artistAffinities).slice(0, 3).join(', ') || 'None yet'}
                        </span>
                      </div>
                      <Button variant="outline" size="sm" onClick={resetTasteProfile}>
                        Reset Inferred Taste Profile
                      </Button>
                    </div>
                  </>
                )}

                {sec.id === 'online' && (
                  <>
                    <Divider />
                    <div className="space-y-4 text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Select
                          label="Preferred Streaming Quality"
                          value={preferredQuality}
                          onChange={(e) => setPreferredQuality(e.target.value as StreamingQuality)}
                          options={[
                            { value: 'auto', label: 'Automatic' },
                            { value: 'data_saver', label: 'Data Saver' },
                            { value: 'low', label: 'Low' },
                            { value: 'normal', label: 'Normal' },
                            { value: 'high', label: 'High' },
                          ]}
                        />
                        <div className="flex flex-col justify-end gap-2">
                          <Toggle checked={dataSaver} onChange={setDataSaver} label="Data Saver mode" />
                          <Toggle
                            checked={fallbackEnabled}
                            onChange={setFallbackEnabled}
                            label="Allow verified provider fallback"
                          />
                        </div>
                      </div>

                      <Divider />

                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                          Music Providers
                        </p>
                        {providersError && <p className="text-xs text-relax-text-muted">{providersError}</p>}
                        <div className="border border-relax-border p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-medium text-relax-text">Spotify Account (OAuth 2.0 PKCE)</span>
                              <p className="text-xs text-relax-text-secondary mt-0.5">
                                {spotifyStatus?.oauthConnected
                                  ? `Connected (${spotifyStatus.displayName ?? 'Spotify User'} · Tier: ${spotifyStatus.subscriptionTier})`
                                  : spotifyStatus?.clientIdConfigured
                                    ? 'Client ID configured. Connect your Spotify account for personalized playlists, followed releases, and Premium Web Playback.'
                                    : 'Set SPOTIFY_CLIENT_ID on the backend to enable Spotify OAuth 2.0 PKCE and dynamic catalog expansion.'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {spotifyStatus?.oauthConnected ? (
                                <Button variant="outline" size="sm" onClick={() => void disconnectSpotify()}>
                                  Disconnect
                                </Button>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={!spotifyStatus?.clientIdConfigured}
                                  onClick={() => {
                                    void startSpotifyOAuth().then((url) => {
                                      if (url) window.location.assign(url);
                                    });
                                  }}
                                >
                                  Connect Spotify
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                        {providers.map((p) => (
                          <div
                            key={p.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-relax-border p-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-relax-text">{p.name}</span>
                                <Badge variant="outline">{p.status}</Badge>
                                {p.latencyMs !== undefined && (
                                  <span className="text-xs text-relax-text-muted">{p.latencyMs}ms</span>
                                )}
                              </div>
                              {p.limitations && (
                                <p className="text-xs text-relax-text-secondary mt-1">{p.limitations}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Button variant="ghost" size="sm" onClick={() => void checkHealth(p.id)}>
                                Check Health
                              </Button>
                              {p.providerType === 'open_catalog' && (
                                <Toggle
                                  checked={p.enabled}
                                  onChange={(val) => void toggleProvider(p.id, val)}
                                  label={p.enabled ? 'Enabled' : 'Disabled'}
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-3 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void clearCache().then((n) => setCacheMessage(`Cleared ${n} cached entries.`));
                          }}
                        >
                          Clear Catalog Cache
                        </Button>
                        {cacheMessage && <span className="text-xs text-relax-text-secondary">{cacheMessage}</span>}
                      </div>
                    </div>
                  </>
                )}

                {sec.id === 'local' && (
                  <>
                    <Divider />
                    <div className="space-y-4 text-sm">
                      <Toggle
                        checked={recursiveScan}
                        onChange={setRecursiveScan}
                        label="Scan subfolders recursively"
                      />
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Indexed Local Tracks</span>
                        <span className="text-relax-text font-medium">{stats.totalTracks}</span>
                      </div>
                      <div className="pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={stats.totalTracks === 0}
                          onClick={() => setConfirmClearOpen(true)}
                        >
                          Clear Local Index
                        </Button>
                      </div>
                    </div>
                  </>
                )}

                {sec.id === 'appearance' && (
                  <>
                    <Divider />
                    <div className="text-sm space-y-2">
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Theme Mode</span>
                        <span className="text-relax-text font-medium">Monochrome Dark (Locked)</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Artwork Treatment</span>
                        <span className="text-relax-text font-medium">Non-destructive Grayscale</span>
                      </div>
                    </div>
                  </>
                )}

                {sec.id === 'platform' && (
                  <>
                    <Divider />
                    <div className="space-y-4 text-sm">
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Detected Runtime &amp; OS</span>
                        <span className="text-relax-text font-medium">
                          {platformEnv.runtime} / {platformEnv.os} ({platformEnv.formFactor})
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-relax-text-secondary">Power Mode</span>
                        <Select
                          aria-label="Power Mode"
                          value={powerMode}
                          onChange={(e) => setPowerMode(e.target.value as 'battery_saver' | 'balanced' | 'performance')}
                          options={[
                            { value: 'battery_saver', label: 'Battery Saver' },
                            { value: 'balanced', label: 'Balanced' },
                            { value: 'performance', label: 'Performance' },
                          ]}
                        />
                      </div>
                      <Toggle
                        checked={pauseOnHeadphoneDisconnect}
                        onChange={setPauseOnHeadphoneDisconnect}
                        label="Pause playback when headphones disconnect"
                      />
                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                        {Object.entries(platformCaps)
                          .slice(0, 8)
                          .map(([key, level]) => (
                            <div
                              key={key}
                              className="flex items-center justify-between rounded border border-relax-border px-2.5 py-1.5"
                            >
                              <span className="text-relax-text-secondary truncate">{key}</span>
                              <Badge variant="outline">{level}</Badge>
                            </div>
                          ))}
                      </div>
                    </div>
                  </>
                )}

                {sec.id === 'about' && (
                  <>
                    <Divider />
                    <div className="text-sm space-y-2">
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Application</span>
                        <span className="text-relax-text font-medium">RELAX — Music. Without distractions.</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Version</span>
                        <span className="text-relax-text font-medium">{backendHealth?.version ?? '0.1.0'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-relax-text-secondary">Backend API</span>
                        <span className="text-relax-text font-medium">
                          {backendHealth
                            ? `${backendHealth.status.toUpperCase()} (${backendHealth.database})`
                            : backendError ?? 'Offline'}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </Panel>
            ),
          }))}
        />
      </Stack>

      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear Local Music Index?"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void clearIndex();
                setConfirmClearOpen(false);
              }}
            >
              Clear Index
            </Button>
          </>
        }
      >
        <p className="text-sm text-relax-text-secondary">
          This removes RELAX&apos;s local library index and metadata overrides. Your original audio files on disk will not be modified or deleted.
        </p>
      </Modal>
    </Container>
  );
}
