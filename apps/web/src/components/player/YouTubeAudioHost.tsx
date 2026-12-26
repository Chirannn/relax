import { useEffect, useRef } from 'react';
import { youtubePlayerBridge } from '../../services/youtubePlayerBridge';

export function YouTubeAudioHost() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    youtubePlayerBridge.attachContainer(hostRef.current);
    return () => {
      youtubePlayerBridge.attachContainer(null);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed -left-[9999px] -top-[9999px] h-px w-px overflow-hidden opacity-0 pointer-events-none"
    >
      <div ref={hostRef} />
    </div>
  );
}
