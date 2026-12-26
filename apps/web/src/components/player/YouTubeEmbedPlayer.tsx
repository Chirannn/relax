import { ExternalLink } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { Panel } from '@relax/ui';

interface YouTubeEmbedPlayerProps {
  track: Track;
}

export function YouTubeEmbedPlayer({ track }: YouTubeEmbedPlayerProps) {
  if (track.providerId === 'youtube' && track.providerTrackId) {
    const isPlaylist = track.providerTrackId.startsWith('playlist:');
    const rawId = track.providerTrackId.replace('youtube:', '').replace('playlist:', '');
    const embedSrc = isPlaylist
      ? `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(rawId)}&enablejsapi=1&autoplay=1`
      : `https://www.youtube.com/embed/${encodeURIComponent(rawId)}?enablejsapi=1&autoplay=1&rel=0`;

    return (
      <div className="w-full aspect-video overflow-hidden rounded-xl border border-[#292929] bg-black">
        <iframe
          title={track.title}
          src={embedSrc}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (track.providerId === 'spotify' && track.providerTrackId) {
    const cleanId = track.providerTrackId.replace('spotify:', '');
    const spotifyUrl = `https://open.spotify.com/track/${encodeURIComponent(cleanId)}`;
    return (
      <Panel className="flex items-center justify-between gap-2 p-3 text-xs">
        <span className="text-relax-text-secondary">
          {track.availabilityReason ?? 'Spotify Authorized Track'}
        </span>
        <a
          href={spotifyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-relax-text hover:underline shrink-0"
        >
          Open in Spotify <ExternalLink className="h-3 w-3" />
        </a>
      </Panel>
    );
  }

  return null;
}
