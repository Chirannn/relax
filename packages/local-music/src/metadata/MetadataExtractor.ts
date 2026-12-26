import type { AudioMetadata, SupportedAudioFormat } from '../types';

const MAX_ARTWORK_BYTES = 4 * 1024 * 1024; // 4 MB guard against memory exhaustion

export interface ExtractedMetadataResult {
  metadata: AudioMetadata;
  artworkDataUrl?: string;
}

function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

function decodeText(bytes: Uint8Array, encodingByte = 0): string {
  try {
    if (encodingByte === 1 || encodingByte === 2) {
      return new TextDecoder('utf-16').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encodingByte === 3) {
      return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
    }
    return new TextDecoder('latin1').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function toBase64DataUrl(mime: string, data: Uint8Array): string | undefined {
  if (data.byteLength === 0 || data.byteLength > MAX_ARTWORK_BYTES) return undefined;
  const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return `data:${safeMime};base64,${btoa(binary)}`;
}

function readSynchsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function parseId3v2(bytes: Uint8Array, meta: AudioMetadata): string | undefined {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return undefined;
  }
  const version = bytes[3];
  const tagSize = readSynchsafeInt(bytes, 6);
  const end = Math.min(bytes.length, 10 + tagSize);
  let pos = 10;
  let artworkUrl: string | undefined;

  while (pos + 10 <= end) {
    const frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize = version >= 4 ? readSynchsafeInt(bytes, pos + 4) : readUint32BE(bytes, pos + 4);
    pos += 10;
    if (frameSize <= 0 || pos + frameSize > end) break;

    const payload = bytes.subarray(pos, pos + frameSize);
    pos += frameSize;

    if (frameId === 'APIC' && !artworkUrl && payload.length > 4) {
      let idx = 1; // skip encoding
      while (idx < payload.length && payload[idx] !== 0) idx += 1;
      const mime = decodeText(payload.subarray(1, idx)) || 'image/jpeg';
      idx += 2; // null + pictureType
      while (idx < payload.length && payload[idx] !== 0) idx += 1; // skip description
      idx += 1;
      if (idx < payload.length) {
        artworkUrl = toBase64DataUrl(mime, payload.subarray(idx));
      }
      continue;
    }

    const encoding = payload[0];
    const text = decodeText(payload.subarray(1), encoding);
    if (!text) continue;

    switch (frameId) {
      case 'TIT2':
        meta.title = text;
        break;
      case 'TPE1':
        meta.artist = text;
        break;
      case 'TPE2':
        meta.albumArtist = text;
        break;
      case 'TALB':
        meta.album = text;
        break;
      case 'TCON':
        meta.genre = text;
        break;
      case 'TYER':
      case 'TDRC': {
        const y = parseInt(text.slice(0, 4), 10);
        if (!Number.isNaN(y) && y > 1000 && y < 3000) meta.year = y;
        break;
      }
      case 'TRCK': {
        const n = parseInt(text.split('/')[0], 10);
        if (!Number.isNaN(n)) meta.trackNumber = n;
        break;
      }
      case 'TPOS': {
        const n = parseInt(text.split('/')[0], 10);
        if (!Number.isNaN(n)) meta.discNumber = n;
        break;
      }
      case 'TCOM':
        meta.composer = text;
        break;
    }
  }
  return artworkUrl;
}

function parseFlac(bytes: Uint8Array, meta: AudioMetadata): string | undefined {
  if (
    bytes.length < 8 ||
    bytes[0] !== 0x66 ||
    bytes[1] !== 0x4c ||
    bytes[2] !== 0x61 ||
    bytes[3] !== 0x43
  ) {
    return undefined;
  }

  let pos = 4;
  let artworkUrl: string | undefined;

  while (pos + 4 <= bytes.length) {
    const header = bytes[pos];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockSize = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
    pos += 4;
    if (pos + blockSize > bytes.length) break;

    const block = bytes.subarray(pos, pos + blockSize);
    pos += blockSize;

    // STREAMINFO
    if (blockType === 0 && block.length >= 18) {
      const sampleRate = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
      const channels = ((block[12] >> 1) & 0x07) + 1;
      const bitDepth = (((block[12] & 0x01) << 4) | (block[13] >> 4)) + 1;
      const totalSamples =
        ((block[13] & 0x0f) * 2 ** 32) +
        readUint32BE(block, 14);
      if (sampleRate > 0) {
        meta.sampleRate = sampleRate;
        meta.channels = channels;
        meta.bitDepth = bitDepth;
        meta.codec = 'FLAC';
        if (totalSamples > 0) {
          meta.durationMs = Math.round((totalSamples / sampleRate) * 1000);
        }
      }
    }

    // VORBIS_COMMENT
    if (blockType === 4 && block.length >= 8) {
      let cPos = 0;
      const vendorLen = readUint32LE(block, cPos);
      cPos += 4 + vendorLen;
      if (cPos + 4 <= block.length) {
        const count = readUint32LE(block, cPos);
        cPos += 4;
        for (let i = 0; i < count && cPos + 4 <= block.length; i += 1) {
          const len = readUint32LE(block, cPos);
          cPos += 4;
          if (cPos + len > block.length) break;
          const comment = new TextDecoder('utf-8').decode(block.subarray(cPos, cPos + len));
          cPos += len;
          const eq = comment.indexOf('=');
          if (eq <= 0) continue;
          const key = comment.slice(0, eq).toUpperCase();
          const val = comment.slice(eq + 1).trim();
          if (key === 'TITLE') meta.title = val;
          else if (key === 'ARTIST') meta.artist = val;
          else if (key === 'ALBUMARTIST') meta.albumArtist = val;
          else if (key === 'ALBUM') meta.album = val;
          else if (key === 'GENRE') meta.genre = val;
          else if (key === 'COMPOSER') meta.composer = val;
          else if (key === 'DATE' || key === 'YEAR') {
            const y = parseInt(val.slice(0, 4), 10);
            if (!Number.isNaN(y)) meta.year = y;
          } else if (key === 'TRACKNUMBER') {
            const n = parseInt(val, 10);
            if (!Number.isNaN(n)) meta.trackNumber = n;
          } else if (key === 'DISCNUMBER') {
            const n = parseInt(val, 10);
            if (!Number.isNaN(n)) meta.discNumber = n;
          }
        }
      }
    }

    // PICTURE
    if (blockType === 6 && !artworkUrl && block.length >= 32) {
      let pPos = 4; // pictureType
      const mimeLen = readUint32BE(block, pPos);
      pPos += 4;
      const mime = new TextDecoder('latin1').decode(block.subarray(pPos, pPos + mimeLen));
      pPos += mimeLen;
      const descLen = readUint32BE(block, pPos);
      pPos += 4 + descLen + 16; // skip desc + width/height/depth/colors
      if (pPos + 4 <= block.length) {
        const picLen = readUint32BE(block, pPos);
        pPos += 4;
        if (pPos + picLen <= block.length) {
          artworkUrl = toBase64DataUrl(mime, block.subarray(pPos, pPos + picLen));
        }
      }
    }

    if (isLast) break;
  }

  return artworkUrl;
}

function parseWav(bytes: Uint8Array, meta: AudioMetadata): void {
  if (
    bytes.length < 44 ||
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46
  ) {
    return;
  }

  let pos = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (pos + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const chunkSize = readUint32LE(bytes, pos + 4);
    pos += 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && pos + 16 <= bytes.length) {
      meta.channels = readUint16LE(bytes, pos + 2);
      meta.sampleRate = readUint32LE(bytes, pos + 4);
      byteRate = readUint32LE(bytes, pos + 8);
      meta.bitDepth = readUint16LE(bytes, pos + 14);
      meta.codec = 'PCM';
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
    }

    pos += chunkSize + (chunkSize % 2);
  }

  if (byteRate > 0 && dataSize > 0) {
    meta.durationMs = Math.round((dataSize / byteRate) * 1000);
    meta.bitrate = Math.round((byteRate * 8) / 1000);
  }
}

export async function extractAudioMetadata(
  fileName: string,
  buffer: ArrayBuffer,
  format: SupportedAudioFormat
): Promise<ExtractedMetadataResult> {
  const bytes = new Uint8Array(buffer);
  const metadata: AudioMetadata = {
    title: stripExtension(fileName),
    durationMs: 0,
    codec: format.toUpperCase(),
  };

  let artworkDataUrl: string | undefined;

  try {
    if (format === 'mp3') {
      artworkDataUrl = parseId3v2(bytes, metadata);
    } else if (format === 'flac') {
      artworkDataUrl = parseFlac(bytes, metadata);
    } else if (format === 'wav') {
      parseWav(bytes, metadata);
    }
  } catch {
    // Gracefully fall back to filename metadata on malformed binary tags.
  }

  return { metadata, artworkDataUrl };
}
