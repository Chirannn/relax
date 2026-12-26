import { useEffect, useState } from 'react';
import {
  BUILTIN_AUDIO_PROFILES,
} from '@relax/audio-engine';
import type {
  AudioPerformanceMode,
  CompressionPreset,
  NormalizationMode,
  VisualizerMode,
} from '@relax/shared-types';
import { Badge, Button, Divider, Input, Select, Slider, Toggle } from '@relax/ui';
import { useAudioEnhancementsStore } from '../../store/useAudioEnhancementsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { EqualizerPanel } from './EqualizerPanel';
import { VisualizerCanvas } from './VisualizerCanvas';

export function AudioSettingsSection() {
  const { currentTrack } = usePlayerShellStore();
  const {
    settings,
    customProfiles,
    outputDevices,
    capabilities,
    diagnostics,
    applyAndPersist,
    setTone,
    setCompressionPreset,
    setNormalizationMode,
    setPlaybackSpeed,
    setPerformanceMode,
    setVisualizerMode,
    applyProfile,
    saveCustomProfile,
    deleteCustomProfile,
    refreshOutputDevices,
    selectOutputDevice,
    refreshDiagnostics,
    resetAll,
  } = useAudioEnhancementsStore();

  const [profileName, setProfileName] = useState('');

  useEffect(() => {
    void refreshOutputDevices();
    refreshDiagnostics(currentTrack);
  }, [refreshOutputDevices, refreshDiagnostics, currentTrack]);

  const allProfiles = [...BUILTIN_AUDIO_PROFILES, ...customProfiles];

  return (
    <>
      <Divider />
      <div className="space-y-6 text-sm">
        {/* Global Bypass & Profile */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Toggle
            checked={settings.dspBypass}
            onChange={(val) => applyAndPersist({ dspBypass: val })}
            label="Direct DSP Bypass (unprocessed signal path)"
          />
          <Button variant="ghost" size="sm" onClick={resetAll}>
            Reset All Audio Settings
          </Button>
        </div>

        {/* Audio Effect Profiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Select
            label="Audio Effect Profile"
            value={settings.activeProfileId}
            onChange={(e) => applyProfile(e.target.value)}
            options={allProfiles.map((p) => ({
              value: p.id,
              label: p.isBuiltin ? p.name : `${p.name} (Custom)`,
            }))}
          />
          <div className="flex items-center gap-2">
            <Input
              aria-label="New audio profile name"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Save profile as..."
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!profileName.trim()}
              onClick={() => {
                saveCustomProfile(profileName);
                setProfileName('');
              }}
            >
              Save
            </Button>
            {customProfiles.some((p) => p.id === settings.activeProfileId) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => deleteCustomProfile(settings.activeProfileId)}
              >
                Delete
              </Button>
            )}
          </div>
        </div>

        <Divider />

        {/* 10-Band Equalizer */}
        <EqualizerPanel />

        <Divider />

        {/* Bass, Treble & Stereo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-relax-text-secondary">Bass (Low-Shelf)</span>
              <span className="text-relax-text">{settings.tone.bassDb} dB</span>
            </div>
            <Slider
              aria-label="Bass gain"
              min={-12}
              max={12}
              step={0.5}
              value={settings.tone.bassDb}
              disabled={!capabilities.bassControl || settings.dspBypass}
              onChange={(v) => setTone(v, settings.tone.trebleDb)}
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-relax-text-secondary">Treble (High-Shelf)</span>
              <span className="text-relax-text">{settings.tone.trebleDb} dB</span>
            </div>
            <Slider
              aria-label="Treble gain"
              min={-12}
              max={12}
              step={0.5}
              value={settings.tone.trebleDb}
              disabled={!capabilities.trebleControl || settings.dspBypass}
              onChange={(v) => setTone(settings.tone.bassDb, v)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-relax-text-secondary">Stereo Balance</span>
              <span className="text-relax-text">
                {settings.stereoBalance === 0
                  ? 'Center'
                  : settings.stereoBalance < 0
                    ? `L ${Math.abs(Math.round(settings.stereoBalance * 100))}%`
                    : `R ${Math.round(settings.stereoBalance * 100)}%`}
              </span>
            </div>
            <Slider
              aria-label="Stereo balance"
              min={-1}
              max={1}
              step={0.05}
              value={settings.stereoBalance}
              disabled={!capabilities.stereoBalance || settings.dspBypass || settings.monoAudio}
              onChange={(v) => applyAndPersist({ stereoBalance: v })}
            />
            <Toggle
              checked={settings.monoAudio}
              disabled={!capabilities.monoAudio || settings.dspBypass}
              onChange={(val) => applyAndPersist({ monoAudio: val })}
              label="Mono audio"
            />
          </div>
        </div>

        <Divider />

        {/* Normalization, Dynamics, Playback Speed & Crossfade */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Volume Normalization (LUFS Target)"
            value={settings.normalizationMode}
            disabled={!capabilities.normalization || settings.dspBypass}
            onChange={(e) => setNormalizationMode(e.target.value as NormalizationMode)}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'quiet', label: 'Quiet (-19 LUFS)' },
              { value: 'normal', label: 'Normal (-14 LUFS)' },
              { value: 'loud', label: 'Loud (-11 LUFS)' },
            ]}
          />

          <Select
            label="Dynamic Range Compression"
            value={settings.dynamics.preset}
            disabled={!capabilities.compression || settings.dspBypass}
            onChange={(e) => setCompressionPreset(e.target.value as CompressionPreset)}
            options={[
              { value: 'off', label: 'Off (Natural Dynamics)' },
              { value: 'light', label: 'Light Compression' },
              { value: 'night', label: 'Night Listening' },
              { value: 'speech', label: 'Speech Enhancement' },
            ]}
          />

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-relax-text-secondary">Crossfade Duration</span>
              <span className="text-relax-text">
                {settings.crossfadeSeconds === 0 ? 'Off' : `${settings.crossfadeSeconds}s`}
              </span>
            </div>
            <Slider
              aria-label="Crossfade duration"
              min={0}
              max={12}
              step={1}
              value={settings.crossfadeSeconds}
              disabled={!capabilities.crossfade}
              onChange={(v) => applyAndPersist({ crossfadeSeconds: v })}
            />
          </div>

          <div className="space-y-2">
            <Select
              label="Playback Speed"
              value={String(settings.playbackSpeed)}
              onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
              options={[
                { value: '0.5', label: '0.50×' },
                { value: '0.75', label: '0.75×' },
                { value: '0.9', label: '0.90×' },
                { value: '1', label: '1.00× (Normal)' },
                { value: '1.1', label: '1.10×' },
                { value: '1.25', label: '1.25×' },
                { value: '1.5', label: '1.50×' },
                { value: '1.75', label: '1.75×' },
                { value: '2', label: '2.00×' },
              ]}
            />
            <Toggle
              checked={settings.preservesPitch}
              disabled={!capabilities.pitchPreservation}
              onChange={(val) => setPlaybackSpeed(settings.playbackSpeed, val)}
              label="Preserve pitch when changing speed"
            />
          </div>
        </div>

        <Divider />

        {/* Output Device, Performance Mode & Visualizer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Select
                label="Audio Output Device"
                value={settings.preferredOutputDeviceId}
                disabled={!capabilities.outputDeviceSelection}
                onChange={(e) => void selectOutputDevice(e.target.value)}
                options={outputDevices.map((d) => ({ value: d.deviceId, label: d.label }))}
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => void refreshOutputDevices()}>
              Refresh
            </Button>
          </div>

          <Select
            label="DSP Performance Mode"
            value={settings.performanceMode}
            onChange={(e) => setPerformanceMode(e.target.value as AudioPerformanceMode)}
            options={[
              { value: 'battery_saver', label: 'Battery Saver (256 FFT, 20fps)' },
              { value: 'balanced', label: 'Balanced (1024 FFT, 30fps)' },
              { value: 'high_quality', label: 'High Quality (2048 FFT, 60fps)' },
            ]}
          />

          <Select
            label="Visualizer Mode"
            value={settings.visualizerMode}
            onChange={(e) => setVisualizerMode(e.target.value as VisualizerMode)}
            options={[
              { value: 'spectrum', label: 'Frequency Spectrum' },
              { value: 'waveform', label: 'Waveform' },
              { value: 'minimal_bars', label: 'Minimal Frequency Bars' },
              { value: 'oscilloscope', label: 'Oscilloscope' },
              { value: 'circular', label: 'Circular Spectrum' },
              { value: 'channel_meters', label: 'L/R Channel Meters' },
              { value: 'peak_meters', label: 'Peak Level Meters' },
            ]}
          />

          <div className="space-y-2">
            <Toggle
              checked={settings.visualizerEnabled}
              onChange={(val) => applyAndPersist({ visualizerEnabled: val })}
              label="Enable real-time audio visualizer"
            />
            <VisualizerCanvas />
          </div>
        </div>

        <Divider />

        {/* Audio Signal Information Panel */}
        <div className="border border-relax-border p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Audio Signal Diagnostics
            </span>
            <div className="flex items-center gap-2">
              <Badge variant="outline">
                {capabilities.gaplessPlayback === 'reduced_gap' ? 'Reduced-Gap' : capabilities.gaplessPlayback}
              </Badge>
              <Button variant="ghost" size="sm" onClick={() => refreshDiagnostics(currentTrack)}>
                Refresh
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-relax-text-muted">Source Format: </span>
              <span className="text-relax-text">{diagnostics.trackFormat ?? 'Unavailable'}</span>
            </div>
            <div>
              <span className="text-relax-text-muted">Processing Rate: </span>
              <span className="text-relax-text">
                {diagnostics.processingSampleRateHz ? `${diagnostics.processingSampleRateHz} Hz` : 'Idle'}
              </span>
            </div>
            <div>
              <span className="text-relax-text-muted">Headroom Trim: </span>
              <span className="text-relax-text">-{diagnostics.headroomReductionDb} dB</span>
            </div>
            <div>
              <span className="text-relax-text-muted">Peak Level: </span>
              <span className="text-relax-text">
                {diagnostics.peakLevelDb !== null ? `${diagnostics.peakLevelDb} dBFS` : 'Idle'}
              </span>
            </div>
            <div>
              <span className="text-relax-text-muted">Latency: </span>
              <span className="text-relax-text">
                {diagnostics.processingLatencyMs !== null ? `${diagnostics.processingLatencyMs} ms` : 'Unavailable'}
              </span>
            </div>
            <div>
              <span className="text-relax-text-muted">Output: </span>
              <span className="text-relax-text">{diagnostics.outputDeviceLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
