import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Button, Divider, Drawer, IconButton, QueueItem } from '@relax/ui';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

export function QueueDrawer() {
  const {
    currentTrack,
    queue,
    isQueueOpen,
    setQueueOpen,
    selectTrack,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
  } = usePlayerShellStore();

  return (
    <Drawer open={isQueueOpen} onClose={() => setQueueOpen(false)} title="Playback Queue" side="right">
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted mb-2">
            Now Playing
          </p>
          {currentTrack ? (
            <QueueItem track={currentTrack} isCurrent />
          ) : (
            <p className="text-sm text-relax-text-secondary py-2">No track selected.</p>
          )}
        </div>

        <Divider />

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Next Up ({queue.length})
            </p>
            {queue.length > 0 && (
              <Button variant="ghost" size="sm" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={clearQueue}>
                Clear
              </Button>
            )}
          </div>

          {queue.length === 0 ? (
            <p className="text-sm text-relax-text-secondary py-4">
              Your queue is empty. Add tracks from your library or search once a source is connected.
            </p>
          ) : (
            <div className="space-y-1">
              {queue.map((entry, idx) => (
                <div key={entry.queueEntryId} className="flex items-center gap-1">
                  <div className="flex-1 min-w-0">
                    <QueueItem
                      track={entry.track}
                      onSelect={selectTrack}
                      onRemove={() => removeFromQueue(entry.queueEntryId)}
                    />
                  </div>
                  <div className="flex flex-col shrink-0">
                    <IconButton
                      aria-label={`Move ${entry.track.title} up`}
                      size="sm"
                      disabled={idx === 0}
                      onClick={() => moveQueueItem(idx, idx - 1)}
                      icon={<ArrowUp className="h-3 w-3" />}
                    />
                    <IconButton
                      aria-label={`Move ${entry.track.title} down`}
                      size="sm"
                      disabled={idx === queue.length - 1}
                      onClick={() => moveQueueItem(idx, idx + 1)}
                      icon={<ArrowDown className="h-3 w-3" />}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
