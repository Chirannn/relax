import { useState } from 'react';
import { Button, Modal } from '@relax/ui';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

function formatStamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

export function LyricsEditorModal({
  open,
  onClose,
  trackId,
}: {
  open: boolean;
  onClose: () => void;
  trackId: string;
}) {
  const { positionMs } = usePlayerShellStore();
  const { document: doc, importLrcForTrack, exportCurrentLrc } = useLyricsStore();

  const initialText = doc?.isExportable ? exportCurrentLrc() ?? doc.plainText ?? '' : '';
  const [history, setHistory] = useState<string[]>([initialText]);
  const [cursor, setCursor] = useState(0);

  const text = history[cursor] ?? '';

  const pushText = (next: string) => {
    const sliced = history.slice(0, cursor + 1);
    setHistory([...sliced, next]);
    setCursor(sliced.length);
  };

  const handleInsertStamp = () => {
    const stamp = formatStamp(positionMs);
    pushText(text ? `${text}\n${stamp} ` : `${stamp} `);
  };

  const handleSave = () => {
    importLrcForTrack(trackId, text, true);
    onClose();
  };

  const handleExport = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trackId}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal open={open} onClose={onClose} title="Local Lyrics & LRC Editor" className="max-w-xl">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleInsertStamp}>
              Stamp Current Time ({formatStamp(positionMs)})
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={cursor <= 0}
              onClick={() => setCursor((c) => Math.max(0, c - 1))}
            >
              Undo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={cursor >= history.length - 1}
              onClick={() => setCursor((c) => Math.min(history.length - 1, c + 1))}
            >
              Redo
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={!text.trim()}>
            Export .LRC
          </Button>
        </div>

        <textarea
          aria-label="Lyrics editor text"
          value={text}
          onChange={(e) => pushText(e.target.value)}
          rows={12}
          className="w-full bg-relax-bg border border-relax-border p-3 text-sm font-mono text-relax-text"
          placeholder="[00:12.00] First line of lyrics..."
        />

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave} disabled={!text.trim()}>
            Save Local Lyrics
          </Button>
        </div>
      </div>
    </Modal>
  );
}
