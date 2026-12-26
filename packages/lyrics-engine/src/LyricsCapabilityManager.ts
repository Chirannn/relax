import type { LyricsCapabilities, LyricsDocument } from '@relax/shared-types';

export class LyricsCapabilityManager {
  detect(doc: LyricsDocument | null, canSeekAudio = true): LyricsCapabilities {
    if (!doc) {
      return {
        plain: false,
        lineSync: false,
        wordSync: false,
        translation: false,
        transliteration: false,
        timingAdjustment: false,
        clickToSeek: false,
        localStorage: false,
        offlineAvailable: false,
        editable: false,
        exportable: false,
      };
    }

    const hasSync = doc.syncType === 'line' || doc.syncType === 'word';
    return {
      plain: doc.lines.length > 0 || Boolean(doc.plainText),
      lineSync: hasSync,
      wordSync: doc.syncType === 'word',
      translation: doc.lines.some((l) => Boolean(l.translation)),
      transliteration: doc.lines.some((l) => Boolean(l.transliteration)),
      timingAdjustment: hasSync,
      clickToSeek: hasSync && canSeekAudio,
      localStorage: doc.sourceType === 'user_custom' || doc.sourceType === 'local_lrc' || doc.sourceType === 'embedded',
      offlineAvailable: doc.isOfflineAvailable,
      editable: doc.isEditable,
      exportable: doc.isExportable,
    };
  }
}
