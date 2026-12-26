import { Drawer, Modal } from '@relax/ui';
import { useLyricsStore } from '../../store/useLyricsStore';
import { LyricsPanel } from './LyricsPanel';

export function LyricsDrawerAndModal() {
  const { isPanelOpen, isFullScreenOpen, setPanelOpen, setFullScreenOpen } = useLyricsStore();

  return (
    <>
      <Drawer
        open={isPanelOpen && !isFullScreenOpen}
        onClose={() => setPanelOpen(false)}
        title="Lyrics"
      >
        <div className="h-[calc(100vh-8rem)]">
          <LyricsPanel />
        </div>
      </Drawer>

      <Modal
        open={isFullScreenOpen}
        onClose={() => setFullScreenOpen(false)}
        title="Lyrics"
        className="max-w-4xl h-[85vh]"
      >
        <div className="h-[68vh]">
          <LyricsPanel fullScreen />
        </div>
      </Modal>
    </>
  );
}
