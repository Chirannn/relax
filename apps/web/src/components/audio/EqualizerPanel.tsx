import { useMemo, useState } from 'react';
import { BUILTIN_EQ_PRESETS } from '@relax/audio-engine';
import { EQ_BAND_FREQUENCIES } from '@relax/shared-types';
import { Badge, Button, Input, Select, Slider, Toggle } from '@relax/ui';
import { useAudioEnhancementsStore } from '../../store/useAudioEnhancementsStore';
import { playbackController } from '../../store/usePlayerShellStore';

function formatFreq(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

export function EqualizerPanel() {
  const {
    settings,
    customPresets,
    capabilities,
    applyAndPersist,
    setEqualizerBand,
    selectPreset,
    saveCustomPreset,
    deleteCustomPreset,
    importPresetJson,
  } = useAudioEnhancementsStore();

  const [newPresetName, setNewPresetName] = useState('');
  const [importJson, setImportJson] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [presetMsg, setPresetMsg] = useState<string | null>(null);

  const allPresets = useMemo(
    () => [...BUILTIN_EQ_PRESETS, ...customPresets],
    [customPresets],
  );

  const responseCurve = useMemo(() => {
    const computed = playbackController.engine.computeFrequencyResponse(EQ_BAND_FREQUENCIES);
    const hasEngine = computed.some((v) => v !== 0);
    return hasEngine ? computed : settings.bands;
  }, [settings.bands, settings.tone.bassDb, settings.tone.trebleDb, settings.equalizerEnabled]);

  const svgPath = useMemo(() => {
    const width = 300;
    const height = 80;
    const pts = responseCurve.map((db, idx) => {
      const x = (idx / (EQ_BAND_FREQUENCIES.length - 1)) * width;
      const clamped = Math.max(-12, Math.min(12, db));
      const y = height / 2 - (clamped / 12) * (height / 2 - 6);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return pts.join(' ');
  }, [responseCurve]);

  const handleSavePreset = () => {
    if (!newPresetName.trim()) return;
    const saved = saveCustomPreset(newPresetName);
    setNewPresetName('');
    setPresetMsg(`Saved preset "${saved.name}".`);
  };

  const handleExport = () => {
    const active = allPresets.find((p) => p.id === settings.presetId);
    const payload = JSON.stringify(
      {
        name: active?.name ?? 'RELAX EQ Export',
        bands: settings.bands,
        preampDb: settings.preampDb,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relax-eq-${settings.presetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    try {
      const imported = importPresetJson(importJson);
      setImportJson('');
      setImportOpen(false);
      setPresetMsg(`Imported "${imported.name}".`);
    } catch (err) {
      setPresetMsg(err instanceof Error ? err.message : 'Invalid preset JSON');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Toggle
            checked={settings.equalizerEnabled}
            disabled={!capabilities.equalizer || settings.dspBypass}
            onChange={(val) => applyAndPersist({ equalizerEnabled: val })}
            label="10-Band Graphic Equalizer"
          />
          {!capabilities.equalizer && <Badge variant="outline">Unavailable</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => selectPreset('flat')}>
            Reset Flat
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            Export
          </Button>
          <Button variant="outline" size="sm" onClick={() => setImportOpen((v) => !v)}>
            Import
          </Button>
        </div>
      </div>

      {/* Monochrome Frequency Response Curve */}
      <div className="border border-relax-border bg-relax-bg p-3">
        <svg
          viewBox="0 0 300 80"
          className="w-full h-20 overflow-visible"
          role="img"
          aria-label="Equalizer frequency response curve"
        >
          <line x1="0" y1="40" x2="300" y2="40" stroke="#292929" strokeWidth="1" />
          <line x1="0" y1="20" x2="300" y2="20" stroke="#191919" strokeWidth="1" />
          <line x1="0" y1="60" x2="300" y2="60" stroke="#191919" strokeWidth="1" />
          <path d={svgPath} fill="none" stroke="#FFFFFF" strokeWidth="1.75" />
        </svg>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Select
          label="Equalizer Preset"
          value={settings.presetId}
          disabled={!capabilities.equalizer || settings.dspBypass}
          onChange={(e) => selectPreset(e.target.value)}
          options={allPresets.map((p) => ({
            value: p.id,
            label: p.isBuiltin ? p.name : `${p.name} (Custom)`,
          }))}
        />
        <div className="flex items-center gap-2">
          <Input
            aria-label="New custom preset name"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="Save current as preset..."
          />
          <Button variant="outline" size="sm" onClick={handleSavePreset} disabled={!newPresetName.trim()}>
            Save
          </Button>
          {customPresets.some((p) => p.id === settings.presetId) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => deleteCustomPreset(settings.presetId)}
            >
              Delete
            </Button>
          )}
        </div>
      </div>

      {importOpen && (
        <div className="space-y-2 border border-relax-border p-3">
          <textarea
            aria-label="Preset JSON"
            className="w-full h-24 bg-relax-bg border border-relax-border p-2 text-xs text-relax-text"
            placeholder='{"name":"My EQ","bands":[0,0,0,0,0,0,0,0,0,0],"preampDb":0}'
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
          />
          <Button variant="primary" size="sm" onClick={handleImport}>
            Validate & Import Preset
          </Button>
        </div>
      )}

      {presetMsg && <p className="text-xs text-relax-text-secondary">{presetMsg}</p>}

      {/* 10 Frequency Band Sliders */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {EQ_BAND_FREQUENCIES.map((freq, idx) => {
          const val = settings.bands[idx] ?? 0;
          return (
            <div key={freq} className="border border-relax-border p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-relax-text">{formatFreq(freq)} Hz</span>
                <span className="text-relax-text-secondary">{val > 0 ? `+${val}` : val} dB</span>
              </div>
              <Slider
                aria-label={`${freq} Hz gain`}
                min={-12}
                max={12}
                step={0.5}
                value={val}
                disabled={!capabilities.equalizer || settings.dspBypass}
                onChange={(v) => setEqualizerBand(idx, v)}
              />
            </div>
          );
        })}
      </div>

      {/* Preamp & Auto Headroom */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-relax-border">
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-relax-text-secondary">Preamp Gain</span>
            <span className="text-relax-text">{settings.preampDb} dB</span>
          </div>
          <Slider
            aria-label="Preamp Gain"
            min={-12}
            max={12}
            step={0.5}
            value={settings.preampDb}
            disabled={!capabilities.equalizer || settings.dspBypass}
            onChange={(v) => applyAndPersist({ preampDb: v })}
          />
        </div>
        <div className="flex items-center">
          <Toggle
            checked={settings.autoHeadroom}
            onChange={(val) => applyAndPersist({ autoHeadroom: val })}
            label="Automatic clipping headroom protection"
          />
        </div>
      </div>
    </div>
  );
}
