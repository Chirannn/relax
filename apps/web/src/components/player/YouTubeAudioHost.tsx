import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { useEffect, useRef } from 'react';
import { youtubePlayerBridge } from '../../services/youtubePlayerBridge';

export function YouTubeAudioHost() {
  const visible = usePlayerShellStore((state) =>
    state.currentTrack?.providerId === 'youtube' || state.currentTrack?.audioFormat === 'youtube_iframe'
  );
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    youtubePlayerBridge.attachContainer(hostRef.current);
    return () => {
      youtubePlayerBridge.attachContainer(null);
    };
  }, []);

  return (
    <div
      hidden={!visible}
      aria-label="YouTube player"
      className="mx-auto w-full max-w-lg shrink-0 aspect-video min-h-[200px] max-h-[288px] bg-black"
    >
      <div ref={hostRef} />
    </div>
  );
}
