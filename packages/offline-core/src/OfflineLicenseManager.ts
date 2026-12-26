import type { DownloadRecord, OfflineLicenseInfo } from '@relax/shared-types';

export class OfflineLicenseManager {
  isLicenseValid(license?: OfflineLicenseInfo, nowMs = Date.now()): boolean {
    if (!license) return true; // Unlicensed public/user-owned download
    if (license.requiresRenewal) return false;
    if (typeof license.expiresAt === 'number' && nowMs >= license.expiresAt) {
      return false;
    }
    return true;
  }

  evaluateRecord(record: DownloadRecord, nowMs = Date.now()): DownloadRecord {
    if (record.status === 'completed' && !this.isLicenseValid(record.license, nowMs)) {
      return {
        ...record,
        status: 'expired',
        updatedAt: nowMs,
      };
    }
    return record;
  }
}
