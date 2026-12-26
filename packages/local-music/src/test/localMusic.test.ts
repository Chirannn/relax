import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectAudioFormat,
  detectDuplicates,
  extractAudioMetadata,
  InMemoryLocalMusicDatabase,
  LocalMusicService,
  searchAndFilterLocalTracks,
  toSharedTrack,
  type LocalTrackRecord,
} from '../index';

function createValidWavBytes(durationSec = 1): Uint8Array<ArrayBuffer> {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples; // 8-bit mono
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byteRate
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Uint8Array(buffer);
}

function createId3v2Mp3Bytes(title: string, artist: string): Uint8Array<ArrayBuffer> {
  const makeFrame = (id: string, text: string) => {
    const encoded = new TextEncoder().encode(text);
    const frame = new Uint8Array(10 + 1 + encoded.length);
    for (let i = 0; i < 4; i += 1) frame[i] = id.charCodeAt(i);
    const size = 1 + encoded.length;
    frame[4] = (size >> 21) & 0x7f;
    frame[5] = (size >> 14) & 0x7f;
    frame[6] = (size >> 7) & 0x7f;
    frame[7] = size & 0x7f;
    frame[10] = 3; // UTF-8
    frame.set(encoded, 11);
    return frame;
  };
  const f1 = makeFrame('TIT2', title);
  const f2 = makeFrame('TPE1', artist);
  const tagSize = f1.length + f2.length;
  const out = new Uint8Array(10 + tagSize);
  out[0] = 0x49;
  out[1] = 0x44;
  out[2] = 0x33;
  out[3] = 4; // ID3v2.4
  out[6] = (tagSize >> 21) & 0x7f;
  out[7] = (tagSize >> 14) & 0x7f;
  out[8] = (tagSize >> 7) & 0x7f;
  out[9] = tagSize & 0x7f;
  out.set(f1, 10);
  out.set(f2, 10 + f1.length);
  return out;
}

describe('AudioFormatDetector & MetadataExtractor', () => {
  it('detects WAV and MP3 via magic bytes and rejects unsupported formats', () => {
    const wav = createValidWavBytes(1);
    expect(detectAudioFormat('tone.wav', wav).format).toBe('wav');
    expect(detectAudioFormat('unknown.txt', new Uint8Array([1, 2, 3, 4])).supported).toBe(false);
  });

  it('extracts WAV duration/sampleRate and ID3v2 UTF-8 metadata', async () => {
    const wav = createValidWavBytes(2);
    const wavMeta = await extractAudioMetadata('test.wav', wav.buffer, 'wav');
    expect(wavMeta.metadata.sampleRate).toBe(8000);
    expect(wavMeta.metadata.durationMs).toBe(2000);

    const mp3 = createId3v2Mp3Bytes('夜に駆ける', 'YOASOBI');
    const mp3Meta = await extractAudioMetadata('song.mp3', mp3.buffer, 'mp3');
    expect(mp3Meta.metadata.title).toBe('夜に駆ける');
    expect(mp3Meta.metadata.artist).toBe('YOASOBI');
  });
});

describe('LocalMusicService (Import, Search, Duplicates, Playlists, Playback)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
  });

  it('imports audio files, handles unsupported files, and resolves playback offline', async () => {
    const service = new LocalMusicService(new InMemoryLocalMusicDatabase());
    await service.init();

    const wavBytes = createValidWavBytes(1);
    const wavFile = new File([wavBytes], 'Monochrome_Tone_日本語.wav', { type: 'audio/wav' });
    const badFile = new File([new Uint8Array([1, 2, 3])], 'notes.txt', { type: 'text/plain' });

    const summary = await service.importFiles([wavFile, badFile]);
    expect(summary.imported).toBe(1);
    expect(summary.failed).toBe(1);

    const tracks = service.getAllTracks();
    expect(tracks).toHaveLength(1);
    expect(tracks[0].metadata.title).toBe('Monochrome_Tone_日本語');

    const shared = toSharedTrack(tracks[0]);
    expect(service.playbackAdapter.canResolve(shared)).toBe(true);
  });

  it('supports scan cancellation via AbortSignal', async () => {
    const service = new LocalMusicService(new InMemoryLocalMusicDatabase());
    const controller = new AbortController();
    controller.abort();

    const wavFile = new File([createValidWavBytes(1)], 'a.wav', { type: 'audio/wav' });
    const summary = await service.importFiles([wavFile], { signal: controller.signal });
    expect(summary.cancelled).toBe(true);
    expect(summary.imported).toBe(0);
  });

  it('detects duplicates, persists overrides/favorites, and exports/imports M3U playlists', async () => {
    const db = new InMemoryLocalMusicDatabase();
    const service = new LocalMusicService(db);
    await service.init();

    const mp3 = createId3v2Mp3Bytes('Track One', 'Artist A');
    const f1 = new File([mp3], 'track1.mp3', { type: 'audio/mpeg', lastModified: 100 });
    Object.defineProperty(f1, 'webkitRelativePath', { value: 'folderA/track1.mp3' });
    const f2 = new File([mp3], 'track1.mp3', { type: 'audio/mpeg', lastModified: 100 });
    Object.defineProperty(f2, 'webkitRelativePath', { value: 'folderB/track1.mp3' });

    await service.importFiles([f1, f2]);
    const dups = service.getDuplicates();
    expect(dups.length).toBe(1);

    const [t1] = service.getAllTracks();
    await service.toggleFavorite(t1.id);
    await service.updateMetadataOverride(t1.id, { title: 'Custom Override' });
    expect(service.searchTracks({ query: 'Custom Override', favoritesOnly: true })).toHaveLength(1);

    await service.restoreOriginalMetadata(t1.id);
    expect(service.getAllTracks()[0].overrides).toBeUndefined();

    const pl = await service.createPlaylist('Offline Mix');
    await service.addTrackToPlaylist(pl.id, t1.id);
    const m3u = service.exportPlaylistM3U(pl.id);
    expect(m3u).toContain('#EXTM3U');
    expect(m3u).toContain('folderA/track1.mp3');

    const reimported = await service.importPlaylistM3U(m3u, 'Reimported');
    expect(reimported.trackIds).toHaveLength(1);
  });

  it('searches 5,000 indexed tracks quickly in memory', () => {
    const records: LocalTrackRecord[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `id-${i}`,
      fileName: `song_${i}.flac`,
      filePath: `music/song_${i}.flac`,
      fileSize: 1000000 + i,
      lastModified: 1000,
      fingerprint: `fp-${i}`,
      format: 'flac',
      metadata: {
        title: i === 4242 ? 'Midnight Monochrome' : `Track ${i}`,
        artist: `Artist ${i % 50}`,
        album: `Album ${i % 100}`,
        durationMs: 180000,
      },
      importedAt: i,
      lastScannedAt: i,
      isAvailable: true,
      isFavorite: false,
      hiddenAsDuplicate: false,
      playCount: 0,
    }));

    const start = performance.now();
    const found = searchAndFilterLocalTracks(records, { query: 'Midnight Monochrome' });
    const elapsedMs = performance.now() - start;

    expect(found).toHaveLength(1);
    expect(elapsedMs).toBeLessThan(200);
    expect(detectDuplicates(records.slice(0, 100))).toEqual([]);
  });
});
