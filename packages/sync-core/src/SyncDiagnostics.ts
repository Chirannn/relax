import type { SyncDiagnosticEntry } from '@relax/shared-types';

const SENSITIVE_PATTERNS = [
  /bearer\s+[a-zA-Z0-9._-]+/gi,
  /token=[a-zA-Z0-9._-]+/gi,
  /[A-Za-z]:\\Users\\[^\\\s]+/g,
  /\/Users\/[^/\s]+/g,
  /\/home\/[^/\s]+/g,
];

export function sanitizeDiagnosticMessage(raw: string): string {
  let sanitized = raw;
  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized;
}

export class SyncDiagnostics {
  private entries: SyncDiagnosticEntry[] = [];
  private maxEntries: number;

  constructor(maxEntries = 100) {
    this.maxEntries = maxEntries;
  }

  record(
    level: SyncDiagnosticEntry['level'],
    category: SyncDiagnosticEntry['category'],
    message: string,
  ): SyncDiagnosticEntry {
    const entry: SyncDiagnosticEntry = {
      id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      level,
      category,
      message: sanitizeDiagnosticMessage(message),
    };
    this.entries = [entry, ...this.entries].slice(0, this.maxEntries);
    return entry;
  }

  getEntries(): SyncDiagnosticEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }
}
