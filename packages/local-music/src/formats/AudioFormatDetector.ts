import type { SupportedAudioFormat } from '../types';

export interface FormatDetectionResult {
  supported: boolean;
  format?: SupportedAudioFormat;
  mimeType?: string;
  playableInBrowser: boolean;
  reason?: string;
}

const EXTENSION_MAP: Record<string, { format: SupportedAudioFormat; mime: string }> = {
  mp3: { format: 'mp3', mime: 'audio/mpeg' },
  flac: { format: 'flac', mime: 'audio/flac' },
  wav: { format: 'wav', mime: 'audio/wav' },
  aac: { format: 'aac', mime: 'audio/aac' },
  m4a: { format: 'm4a', mime: 'audio/mp4' },
  ogg: { format: 'ogg', mime: 'audio/ogg; codecs="vorbis"' },
  opus: { format: 'opus', mime: 'audio/ogg; codecs="opus"' },
  aif: { format: 'aiff', mime: 'audio/aiff' },
  aiff: { format: 'aiff', mime: 'audio/aiff' },
  wma: { format: 'wma', mime: 'audio/x-ms-wma' },
  alac: { format: 'alac', mime: 'audio/mp4; codecs="alac"' },
};

export function detectFormatByMagicBytes(bytes: Uint8Array): SupportedAudioFormat | undefined {
  if (bytes.length < 4) return undefined;

  // ID3v2 or MP3 frame sync (0xFF 0xFB / 0xF3 / 0xF2)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return 'mp3';
  }
  // fLaC
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    return 'flac';
  }
  // RIFF....WAVE
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return 'wav';
  }
  // FORM....AIFF
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x46 &&
    bytes[1] === 0x4f &&
    bytes[2] === 0x52 &&
    bytes[3] === 0x4d &&
    bytes[8] === 0x41 &&
    bytes[9] === 0x49 &&
    bytes[10] === 0x46 &&
    bytes[11] === 0x46
  ) {
    return 'aiff';
  }
  // OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return 'ogg';
  }
  // MP4 / M4A / ALAC (ftyp at offset 4)
  if (
    bytes.length >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'm4a';
  }
  // ASF / WMA
  if (bytes[0] === 0x30 && bytes[1] === 0x26 && bytes[2] === 0xb2 && bytes[3] === 0x75) {
    return 'wma';
  }

  return undefined;
}

export function checkBrowserPlaybackSupport(mimeType: string): boolean {
  if (typeof Audio === 'undefined') return true;
  try {
    const audio = new Audio();
    return audio.canPlayType(mimeType) !== '';
  } catch {
    return true;
  }
}

export function detectAudioFormat(fileName: string, headerBytes?: Uint8Array): FormatDetectionResult {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const extInfo = EXTENSION_MAP[ext];
  const magicFormat = headerBytes ? detectFormatByMagicBytes(headerBytes) : undefined;

  const format = magicFormat ?? extInfo?.format;
  if (!format) {
    return {
      supported: false,
      playableInBrowser: false,
      reason: `Unsupported file format "${ext || 'unknown'}".`,
    };
  }

  const mimeType = extInfo?.mime ?? `audio/${format}`;
  const playableInBrowser = checkBrowserPlaybackSupport(mimeType);

  return {
    supported: true,
    format,
    mimeType,
    playableInBrowser,
  };
}
