import { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  FolderPlus,
  Heart,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Play,
  RotateCcw,
} from 'lucide-react';
import { toSharedTrack, type LocalTrackRecord } from '@relax/local-music';
import { formatDurationMs } from '@relax/utilities';
import {
  Badge,
  Button,
  Dropdown,
  IconButton,
  Input,
  Modal,
  Panel,
  ProgressBar,
  Stack,
  TrackRow,
} from '@relax/ui';
import { useLocalMusicStore } from '../../store/useLocalMusicStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface LocalMusicPanelProps {
  filterText: string;
}

export function LocalMusicPanel({ filterText }: LocalMusicPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [subView, setSubView] = useState<'all' | 'favorites' | 'duplicates' | 'unavailable'>('all');
  const [editingTrack, setEditingTrack] = useState<LocalTrackRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');

  const {
    tracks,
    duplicates,
    stats,
    isScanning,
    importProgress,
    lastSummary,
    init,
    importFiles,
    importDirectory,
    cancelImport,
    toggleFavorite,
    setDuplicateHidden,
    updateMetadata,
    restoreMetadata,
    playLocalTrack,
    playAllLocal,
  } = useLocalMusicStore();

  const { currentTrack, isPlaying, enqueueTrack, togglePlayPause } = usePlayerShellStore();

  useEffect(() => {
    void init();
  }, [init]);

  const handleFolderSelect = async () => {
    const win = window as Window & {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    };
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const handle = await win.showDirectoryPicker();
        await importDirectory(handle);
        return;
      } catch {
        // User cancelled or permission denied; do not fall back unexpectedly.
        return;
      }
    }
    folderInputRef.current?.click();
  };

  const openEditModal = (record: LocalTrackRecord) => {
    const eff = { ...record.metadata, ...record.overrides };
    setEditingTrack(record);
    setEditTitle(eff.title);
    setEditArtist(eff.artist ?? '');
    setEditAlbum(eff.album ?? '');
  };

  const saveEditModal = async () => {
    if (!editingTrack) return;
    await updateMetadata(editingTrack.id, {
      title: editTitle.trim() || editingTrack.metadata.title,
      artist: editArtist.trim() || undefined,
      album: editAlbum.trim() || undefined,
    });
    setEditingTrack(null);
  };

  const normalizedFilter = filterText.trim().toLowerCase();
  const visibleTracks = tracks.filter((t) => {
    if (subView === 'favorites' && !t.isFavorite) return false;
    if (subView === 'unavailable' && t.isAvailable) return false;
    if (subView === 'all' && t.hiddenAsDuplicate) return false;
    if (!normalizedFilter) return true;
    const eff = { ...t.metadata, ...t.overrides };
    return (
      eff.title.toLowerCase().includes(normalizedFilter) ||
      (eff.artist ?? '').toLowerCase().includes(normalizedFilter) ||
      (eff.album ?? '').toLowerCase().includes(normalizedFilter) ||
      t.fileName.toLowerCase().includes(normalizedFilter)
    );
  });

  return (
    <Stack gap="md">
      <Panel
        className="space-y-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length > 0) {
            void importFiles(e.dataTransfer.files);
          }
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-relax-text">Local Music Library</h2>
            <p className="text-xs text-relax-text-secondary mt-0.5">
              Offline-first playback. Original audio files stay on your device and are never uploaded or modified.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<FileAudio className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Import Files
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<FolderPlus className="h-3.5 w-3.5" />}
              onClick={() => void handleFolderSelect()}
            >
              Import Folder
            </Button>
            {tracks.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Play className="h-3.5 w-3.5" />}
                onClick={() => playAllLocal()}
              >
                Play All
              </Button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="audio/*,.mp3,.flac,.wav,.aac,.m4a,.ogg,.opus,.aiff,.wma,.alac"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...({ webkitdirectory: '' } as Record<string, string>)}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        {isScanning && importProgress && (
          <div className="space-y-2 border-t border-relax-border pt-3">
            <div className="flex items-center justify-between text-xs text-relax-text-secondary">
              <span>
                Scanning {importProgress.processed} / {importProgress.total}: {importProgress.currentFile}
              </span>
              <Button variant="ghost" size="sm" onClick={cancelImport}>
                Cancel
              </Button>
            </div>
            <ProgressBar value={importProgress.processed} max={Math.max(importProgress.total, 1)} />
          </div>
        )}

        {lastSummary && (
          <div className="flex flex-wrap items-center gap-2 border-t border-relax-border pt-3 text-xs text-relax-text-secondary">
            <Badge variant="outline">Imported: {lastSummary.imported}</Badge>
            <Badge variant="default">Unchanged: {lastSummary.skipped}</Badge>
            {lastSummary.failed > 0 && <Badge variant="outline">Failed: {lastSummary.failed}</Badge>}
            {lastSummary.cancelled && <Badge variant="outline">Cancelled</Badge>}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-t border-relax-border pt-3 text-xs">
          <div>
            <p className="text-relax-text-muted">Tracks</p>
            <p className="text-relax-text font-medium">{stats.totalTracks}</p>
          </div>
          <div>
            <p className="text-relax-text-muted">Artists</p>
            <p className="text-relax-text font-medium">{stats.totalArtists}</p>
          </div>
          <div>
            <p className="text-relax-text-muted">Albums</p>
            <p className="text-relax-text font-medium">{stats.totalAlbums}</p>
          </div>
          <div>
            <p className="text-relax-text-muted">Duration</p>
            <p className="text-relax-text font-medium">{formatDurationMs(stats.totalDurationMs)}</p>
          </div>
          <div>
            <p className="text-relax-text-muted">Indexed Size</p>
            <p className="text-relax-text font-medium">{formatBytes(stats.totalSizeBytes)}</p>
          </div>
        </div>
      </Panel>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `All Songs (${tracks.filter((t) => !t.hiddenAsDuplicate).length})` },
            { id: 'favorites', label: `Favorites (${tracks.filter((t) => t.isFavorite).length})` },
            { id: 'duplicates', label: `Duplicates (${duplicates.length})` },
            { id: 'unavailable', label: `Unavailable (${stats.unavailableTracks})` },
          ] as const
        ).map((btn) => (
          <Button
            key={btn.id}
            variant={subView === btn.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setSubView(btn.id)}
          >
            {btn.label}
          </Button>
        ))}
      </div>

      {subView === 'duplicates' ? (
        duplicates.length === 0 ? (
          <Panel className="text-sm text-relax-text-secondary">No duplicate tracks detected.</Panel>
        ) : (
          <Stack gap="sm">
            {duplicates.map((group) => (
              <Panel key={group.groupId} className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline">
                    {group.reason === 'identical_file' ? 'Identical File' : 'Metadata Match'}
                  </Badge>
                  <span className="text-xs text-relax-text-muted">{group.tracks.length} files</span>
                </div>
                {group.tracks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-xs py-1 border-t border-relax-border">
                    <span className="text-relax-text truncate">{t.filePath}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void setDuplicateHidden(t.id, !t.hiddenAsDuplicate)}
                    >
                      {t.hiddenAsDuplicate ? 'Unhide' : 'Hide Duplicate'}
                    </Button>
                  </div>
                ))}
              </Panel>
            ))}
          </Stack>
        )
      ) : visibleTracks.length === 0 ? (
        <Panel className="text-sm text-relax-text-secondary">
          No local tracks in this view. Drag and drop audio files here or click Import Files / Import Folder.
        </Panel>
      ) : (
        <div className="divide-y divide-relax-border border border-relax-border">
          {visibleTracks.map((record, idx) => {
            const shared = toSharedTrack(record);
            const isCurrent = currentTrack?.id === record.id;
            return (
              <TrackRow
                key={record.id}
                track={shared}
                index={idx}
                isActive={isCurrent}
                isPlaying={isCurrent && isPlaying}
                onPlay={() => playLocalTrack(record)}
                onPause={togglePlayPause}
                actions={
                  <div className="flex items-center gap-1">
                    <IconButton
                      aria-label={record.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      size="sm"
                      onClick={() => void toggleFavorite(record.id)}
                      icon={
                        <Heart
                          className="h-3.5 w-3.5"
                          fill={record.isFavorite ? '#FFFFFF' : 'none'}
                        />
                      }
                    />
                    <Dropdown
                      trigger={
                        <IconButton
                          aria-label={`Options for ${shared.title}`}
                          size="sm"
                          icon={<MoreHorizontal className="h-4 w-4" />}
                        />
                      }
                      items={[
                        {
                          id: 'queue',
                          label: 'Add to Queue',
                          icon: <ListPlus className="h-3.5 w-3.5" />,
                          onSelect: () => enqueueTrack(shared),
                        },
                        {
                          id: 'edit',
                          label: 'Edit Metadata Override',
                          icon: <Pencil className="h-3.5 w-3.5" />,
                          onSelect: () => openEditModal(record),
                        },
                        ...(record.overrides
                          ? [
                              {
                                id: 'restore',
                                label: 'Restore Original Metadata',
                                icon: <RotateCcw className="h-3.5 w-3.5" />,
                                onSelect: () => void restoreMetadata(record.id),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      <Modal
        open={editingTrack !== null}
        onClose={() => setEditingTrack(null)}
        title="Edit Local Metadata (Non-Destructive)"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setEditingTrack(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void saveEditModal()}>
              Save Override
            </Button>
          </>
        }
      >
        <Stack gap="md">
          <p className="text-xs text-relax-text-secondary">
            Edits are stored in RELAX&apos;s local index. Original audio tags are never modified.
          </p>
          <Input label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          <Input label="Artist" value={editArtist} onChange={(e) => setEditArtist(e.target.value)} />
          <Input label="Album" value={editAlbum} onChange={(e) => setEditAlbum(e.target.value)} />
        </Stack>
      </Modal>
    </Stack>
  );
}
