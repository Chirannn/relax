import { Volume2, VolumeX } from 'lucide-react';
import { cn } from '../../utils/cn';
import { IconButton } from '../basic/IconButton';
import { Slider } from '../basic/Slider';

export interface VolumeControlProps {
  volume: number;
  isMuted: boolean;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  className?: string;
}

export function VolumeControl({
  volume,
  isMuted,
  onVolumeChange,
  onToggleMute,
  className,
}: VolumeControlProps) {
  const effectiveVolume = isMuted ? 0 : Math.round(volume * 100);

  return (
    <div className={cn('flex items-center gap-2 w-32', className)}>
      <IconButton
        aria-label={isMuted ? 'Unmute' : 'Mute'}
        size="sm"
        onClick={onToggleMute}
        icon={isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      />
      <Slider
        aria-label="Volume"
        min={0}
        max={100}
        step={1}
        value={effectiveVolume}
        onChange={(val) => onVolumeChange(val / 100)}
      />
    </div>
  );
}
