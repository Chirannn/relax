import type {
  DeletionTombstone,
  SyncConflictItem,
  SyncEntityType,
} from '@relax/shared-types';

export interface SpokenProgressState {
  contentId: string;
  positionSeconds: number;
  completed: boolean;
  updatedAt: number;
}

export interface PlaylistSyncState {
  playlistId: string;
  name: string;
  trackIds: string[];
  revision: number;
  updatedAt: number;
}

export class ConflictResolver {
  resolveSpokenProgress(
    local: SpokenProgressState,
    remote: SpokenProgressState,
  ): { resolved: SpokenProgressState; conflict?: SyncConflictItem } {
    if (
      local.positionSeconds === remote.positionSeconds &&
      local.completed === remote.completed
    ) {
      return { resolved: remote };
    }

    const useRemote =
      remote.completed && !local.completed
        ? true
        : local.completed && !remote.completed
          ? false
          : remote.updatedAt >= local.updatedAt &&
              remote.positionSeconds >= local.positionSeconds
            ? true
            : local.positionSeconds > remote.positionSeconds &&
                local.updatedAt >= remote.updatedAt
              ? false
              : remote.updatedAt >= local.updatedAt;

    const resolved = useRemote ? remote : local;
    return {
      resolved,
      conflict: {
        conflictId: `conf_${local.contentId}_${Date.now()}`,
        entityType: 'podcast_progress',
        entityId: local.contentId,
        strategy: 'max_progress',
        resolutionSummary: `Kept furthest/latest progress (${Math.round(resolved.positionSeconds)}s)`,
        resolvedAt: Date.now(),
      },
    };
  }

  resolvePlaylistEntries(
    local: PlaylistSyncState,
    remote: PlaylistSyncState,
    tombstones: DeletionTombstone[] = [],
  ): { resolved: PlaylistSyncState; conflict?: SyncConflictItem } {
    const deletedSet = new Set(
      tombstones
        .filter((t) => t.entityType === 'playlist_entry')
        .map((t) => t.entityId),
    );

    const mergedIds: string[] = [];
    const seen = new Set<string>();

    const primary = remote.updatedAt >= local.updatedAt ? remote : local;
    const secondary = primary === remote ? local : remote;

    for (const id of [...primary.trackIds, ...secondary.trackIds]) {
      if (!deletedSet.has(id) && !seen.has(id)) {
        seen.add(id);
        mergedIds.push(id);
      }
    }

    const changed =
      mergedIds.length !== remote.trackIds.length ||
      mergedIds.some((id, idx) => id !== remote.trackIds[idx]);

    const resolved: PlaylistSyncState = {
      playlistId: remote.playlistId,
      name: primary.name,
      trackIds: mergedIds,
      revision: Math.max(local.revision, remote.revision) + (changed ? 1 : 0),
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    };

    if (!changed) {
      return { resolved };
    }

    return {
      resolved,
      conflict: {
        conflictId: `conf_pl_${remote.playlistId}_${Date.now()}`,
        entityType: 'playlist',
        entityId: remote.playlistId,
        strategy: 'union_merge',
        resolutionSummary: `Merged playlist entries (${mergedIds.length} tracks) respecting tombstones`,
        resolvedAt: Date.now(),
      },
    };
  }

  isDeletedByTombstone(
    entityType: SyncEntityType,
    entityId: string,
    localUpdatedAt: number,
    tombstones: DeletionTombstone[],
  ): boolean {
    const match = tombstones.find(
      (t) => t.entityType === entityType && t.entityId === entityId,
    );
    if (!match) return false;
    const deletedMs = Date.parse(match.deletedAt);
    return Number.isFinite(deletedMs) ? deletedMs >= localUpdatedAt : true;
  }
}
