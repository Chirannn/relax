import type { LyricsDocument, LyricsLine, LyricsSourceType, LyricsSyncType, LyricsWord } from '@relax/shared-types';

const LINE_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g;
const OFFSET_TAG_RE = /^\[offset:([+-]?\d+)\]$/i;

function toMs(minStr: string, secStr: string, fracStr?: string): number {
  const min = Number.parseInt(minStr, 10) || 0;
  const sec = Number.parseInt(secStr, 10) || 0;
  let ms = 0;
  if (fracStr) {
    ms = fracStr.length === 2 ? Number.parseInt(fracStr, 10) * 10 : Number.parseInt(fracStr.padEnd(3, '0').slice(0, 3), 10);
  }
  return min * 60000 + sec * 1000 + ms;
}

function formatLrcTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

export class LrcParser {
  parseLrc(
    raw: string,
    options: {
      trackId: string;
      providerId?: string;
      sourceType?: LyricsSourceType;
      attribution?: string;
      isEditable?: boolean;
      isExportable?: boolean;
      isOfflineAvailable?: boolean;
    }
  ): LyricsDocument {
    const normalized = raw.replace(/\r\n?/g, '\n').trim();
    const rawLines = normalized ? normalized.split('\n') : [];
    const parsedLines: LyricsLine[] = [];
    let fileOffsetMs = 0;
    let hasWordSync = false;

    for (let idx = 0; idx < rawLines.length; idx++) {
      const line = rawLines[idx].trim();
      if (!line) continue;

      const offsetMatch = line.match(OFFSET_TAG_RE);
      if (offsetMatch) {
        fileOffsetMs = Number.parseInt(offsetMatch[1], 10) || 0;
        continue;
      }

      // Skip metadata tags like [ar:...], [ti:...], [al:...]
      if (/^\[[a-zA-Z]{2,}:[^\]]*\]$/.test(line) && !LINE_TAG_RE.test(line)) {
        LINE_TAG_RE.lastIndex = 0;
        continue;
      }
      LINE_TAG_RE.lastIndex = 0;

      const timestamps: number[] = [];
      let match: RegExpExecArray | null;
      while ((match = LINE_TAG_RE.exec(line)) !== null) {
        timestamps.push(toMs(match[1], match[2], match[3]));
      }
      LINE_TAG_RE.lastIndex = 0;

      const body = line.replace(LINE_TAG_RE, '').trim();
      if (timestamps.length === 0) {
        // Plain text fallback line if file has no timestamps
        parsedLines.push({
          id: `ln-${idx}`,
          startMs: null,
          text: body,
        });
        continue;
      }

      // Check for Enhanced LRC word tags <mm:ss.xx>
      const words: LyricsWord[] = [];
      let wMatch: RegExpExecArray | null;
      while ((wMatch = WORD_TAG_RE.exec(body)) !== null) {
        const wMs = toMs(wMatch[1], wMatch[2], wMatch[3]);
        const wText = wMatch[4];
        if (wText) {
          words.push({ startMs: wMs, text: wText });
        }
      }
      WORD_TAG_RE.lastIndex = 0;

      const cleanText =
        words.length > 0 ? words.map((w) => w.text).join('').trim() : body;

      if (words.length > 0) {
        hasWordSync = true;
        for (let w = 0; w < words.length - 1; w++) {
          words[w].endMs = words[w + 1].startMs;
        }
      }

      for (const ts of timestamps) {
        parsedLines.push({
          id: `ln-${idx}-${ts}`,
          startMs: Math.max(0, ts + fileOffsetMs),
          text: cleanText,
          words: words.length > 0 ? words : undefined,
        });
      }
    }

    const synced = parsedLines.filter((l) => l.startMs !== null);
    synced.sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));

    for (let i = 0; i < synced.length - 1; i++) {
      synced[i].endMs = synced[i + 1].startMs;
    }

    const isSynced = synced.length > 0;
    const syncType: LyricsSyncType = hasWordSync ? 'word' : isSynced ? 'line' : parsedLines.length > 0 ? 'plain' : 'none';
    const finalLines = isSynced ? synced : parsedLines;

    return {
      id: `lyr-${options.trackId}-${Date.now()}`,
      trackId: options.trackId,
      providerId: options.providerId ?? 'local',
      sourceType: options.sourceType ?? 'local_lrc',
      syncType,
      lines: finalLines,
      plainText: finalLines.map((l) => l.text).join('\n'),
      timingOffsetMs: 0,
      attribution: options.attribution,
      isEditable: options.isEditable ?? true,
      isExportable: options.isExportable ?? true,
      isOfflineAvailable: options.isOfflineAvailable ?? true,
      matchConfidence: 1,
      retrievedAt: Date.now(),
    };
  }

  parsePlainText(
    raw: string,
    options: {
      trackId: string;
      providerId?: string;
      sourceType?: LyricsSourceType;
      attribution?: string;
      isEditable?: boolean;
      isExportable?: boolean;
      isOfflineAvailable?: boolean;
    }
  ): LyricsDocument {
    const clean = raw.replace(/\r\n?/g, '\n').trim();
    const lines: LyricsLine[] = clean
      ? clean.split('\n').map((text, idx) => ({
          id: `pl-${idx}`,
          startMs: null,
          text: text.trim(),
        }))
      : [];

    return {
      id: `lyr-${options.trackId}-${Date.now()}`,
      trackId: options.trackId,
      providerId: options.providerId ?? 'local',
      sourceType: options.sourceType ?? 'provider_plain',
      syncType: lines.length > 0 ? 'plain' : 'none',
      lines,
      plainText: clean,
      timingOffsetMs: 0,
      attribution: options.attribution,
      isEditable: options.isEditable ?? false,
      isExportable: options.isExportable ?? false,
      isOfflineAvailable: options.isOfflineAvailable ?? false,
      matchConfidence: 1,
      retrievedAt: Date.now(),
    };
  }

  parseWebVtt(raw: string, trackId: string): LyricsDocument {
    const blocks = raw.replace(/\r\n?/g, '\n').split(/\n{2,}/);
    const lines: LyricsLine[] = [];
    const tsRe = /(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})/;

    blocks.forEach((block, idx) => {
      const row = block.trim().split('\n');
      for (let i = 0; i < row.length; i++) {
        const m = row[i].match(tsRe);
        if (m) {
          const startH = m[1] ? Number.parseInt(m[1], 10) : 0;
          const startMs = startH * 3600000 + Number.parseInt(m[2], 10) * 60000 + Number.parseInt(m[3], 10) * 1000 + Number.parseInt(m[4], 10);
          const endH = m[5] ? Number.parseInt(m[5], 10) : 0;
          const endMs = endH * 3600000 + Number.parseInt(m[6], 10) * 60000 + Number.parseInt(m[7], 10) * 1000 + Number.parseInt(m[8], 10);
          const text = row.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
          if (text) {
            lines.push({ id: `vtt-${idx}`, startMs, endMs, text });
          }
          break;
        }
      }
    });

    return {
      id: `lyr-vtt-${trackId}`,
      trackId,
      providerId: 'local',
      sourceType: 'local_lrc',
      syncType: lines.length > 0 ? 'line' : 'none',
      lines,
      plainText: lines.map((l) => l.text).join('\n'),
      timingOffsetMs: 0,
      isEditable: true,
      isExportable: true,
      isOfflineAvailable: true,
      matchConfidence: 1,
      retrievedAt: Date.now(),
    };
  }

  serializeToLrc(doc: LyricsDocument): string {
    return doc.lines
      .map((line) =>
        line.startMs !== null
          ? `${formatLrcTimestamp(line.startMs)} ${line.text}`
          : line.text
      )
      .join('\n');
  }
}
