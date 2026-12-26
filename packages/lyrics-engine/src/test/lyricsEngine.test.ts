import { describe, expect, it } from 'vitest';
import {
  LrcParser,
  LyricsCapabilityManager,
  LyricsMatcher,
  LyricsSyncEngine,
} from '../index';

describe('Phase 12 Lyrics Engine', () => {
  const parser = new LrcParser();
  const sync = new LyricsSyncEngine();
  const matcher = new LyricsMatcher();
  const caps = new LyricsCapabilityManager();

  it('parses LRC with multiple timestamps, offset tag, and serializes back to LRC', () => {
    const raw = `[ti:Monochrome]
[offset:500]
[00:05.00][00:25.00]Chorus line
[00:12.50]Second line`;
    const doc = parser.parseLrc(raw, { trackId: 'trk-1' });
    expect(doc.syncType).toBe('line');
    expect(doc.lines).toHaveLength(3);
    expect(doc.lines[0].startMs).toBe(5500);
    expect(doc.lines[1].startMs).toBe(13000);
    expect(doc.lines[2].startMs).toBe(25500);

    const exported = parser.serializeToLrc(doc);
    expect(exported).toContain('[00:05.50] Chorus line');
  });

  it('parses Enhanced LRC word-level timestamps and resolves active line and word', () => {
    const raw = `[00:10.00]<00:10.00>Hello <00:10.50>monochrome <00:11.20>world
[00:15.00]<00:15.00>Next <00:15.40>line`;
    const doc = parser.parseLrc(raw, { trackId: 'trk-2' });
    expect(doc.syncType).toBe('word');
    expect(doc.lines[0].words).toHaveLength(3);

    const at10600 = sync.resolveActiveState(doc, 10600);
    expect(at10600.activeLineIndex).toBe(0);
    expect(at10600.activeWordIndex).toBe(1);
    expect(at10600.activeWord?.text.trim()).toBe('monochrome');

    // Positive timing offset shifts lyrics later
    doc.timingOffsetMs = 1000;
    const withOffset = sync.resolveActiveState(doc, 10600);
    expect(withOffset.activeLineIndex).toBe(-1);
  });

  it('parses WebVTT captions into synchronized lines', () => {
    const vtt = `WEBVTT

00:00:01.000 --> 00:00:03.500
Line one

00:00:04.000 --> 00:00:06.000
Line two`;
    const doc = parser.parseWebVtt(vtt, 'trk-vtt');
    expect(doc.syncType).toBe('line');
    expect(doc.lines).toHaveLength(2);
    expect(doc.lines[0].startMs).toBe(1000);
    expect(doc.lines[1].endMs).toBe(6000);
  });

  it('scores lyrics matches accurately and guards instrumental tracks', () => {
    const track = {
      id: 't1',
      title: 'Night Drive',
      artists: [{ id: 'a1', name: 'RELAX' }],
      durationMs: 200000,
      sourceType: 'stream' as const,
      providerId: 'audius',
      sourceUri: 'https://example.com/1',
      isPlayable: true,
    };
    const goodScore = matcher.computeConfidence(track, {
      title: 'Night Drive',
      artistName: 'RELAX',
      durationMs: 201000,
    });
    expect(goodScore).toBeGreaterThanOrEqual(0.9);

    const liveMismatch = matcher.computeConfidence(track, {
      title: 'Night Drive (Live)',
      artistName: 'RELAX',
      durationMs: 200000,
    });
    expect(liveMismatch).toBeLessThan(goodScore);

    const instrumentalScore = matcher.computeConfidence(
      { ...track, title: 'Night Drive (Instrumental)' },
      { title: 'Night Drive', artistName: 'RELAX', durationMs: 200000 }
    );
    expect(instrumentalScore).toBe(0);
  });

  it('benchmarks binary-search synchronization across 10,000 lines', () => {
    const lines = Array.from({ length: 10000 }, (_, i) => ({
      id: `l-${i}`,
      startMs: i * 1000,
      endMs: (i + 1) * 1000,
      text: `Lyric line ${i}`,
    }));
    const doc = {
      id: 'bench',
      trackId: 'bench',
      providerId: 'local',
      sourceType: 'local_lrc' as const,
      syncType: 'line' as const,
      lines,
      timingOffsetMs: 0,
      isEditable: true,
      isExportable: true,
      isOfflineAvailable: true,
      matchConfidence: 1,
      retrievedAt: Date.now(),
    };

    const start = performance.now();
    let lastIdx = -1;
    for (let i = 0; i < 1000; i++) {
      lastIdx = sync.resolveActiveState(doc, i * 9500).activeLineIndex;
    }
    const elapsedMs = performance.now() - start;
    expect(lastIdx).toBeGreaterThanOrEqual(0);
    expect(elapsedMs).toBeLessThan(100);

    const c = caps.detect(doc, true);
    expect(c.clickToSeek).toBe(true);
    expect(c.offlineAvailable).toBe(true);
  });
});
