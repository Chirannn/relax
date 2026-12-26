export interface IntegrityCheckResult {
  valid: boolean;
  sha256: string;
  byteLength: number;
  reason?: string;
}

export class IntegrityVerifier {
  async computeSha256Hex(data: Uint8Array): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // Deterministic fallback for restricted environments without WebCrypto
    let hash = 2166136261;
    for (let i = 0; i < data.length; i++) {
      hash ^= data[i];
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  async verify(
    data: Uint8Array,
    options: { expectedBytes?: number | null; expectedSha256?: string } = {}
  ): Promise<IntegrityCheckResult> {
    if (data.byteLength === 0) {
      return { valid: false, sha256: '', byteLength: 0, reason: 'Downloaded payload is empty.' };
    }
    if (
      typeof options.expectedBytes === 'number' &&
      options.expectedBytes > 0 &&
      data.byteLength !== options.expectedBytes
    ) {
      return {
        valid: false,
        sha256: '',
        byteLength: data.byteLength,
        reason: `Size mismatch: expected ${options.expectedBytes} bytes, got ${data.byteLength}.`,
      };
    }
    const sha256 = await this.computeSha256Hex(data);
    if (options.expectedSha256 && sha256.toLowerCase() !== options.expectedSha256.toLowerCase()) {
      return {
        valid: false,
        sha256,
        byteLength: data.byteLength,
        reason: 'SHA-256 checksum mismatch.',
      };
    }
    return { valid: true, sha256, byteLength: data.byteLength };
  }
}
