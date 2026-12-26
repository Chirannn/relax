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
      className="fixed bottom-0 right-0 h-0.5 w-0.5 overflow-hidden opacity-[0.01] pointer-events-none"
    >
      <div ref={hostRef} />
    </div>
  );
}
