import { formatDurationMs } from '@relax/utilities';
import { cn } from '../../utils/cn';
import { Slider } from '../basic/Slider';

export interface ProgressControlProps {
  positionMs: number;
  durationMs: number;
  onSeek: (positionMs: number) => void;
  disabled?: boolean;
  className?: string;
}

export function ProgressControl({
  positionMs,
  durationMs,
  onSeek,
  disabled = false,
  className,
}: ProgressControlProps) {
  return (
    <div className={cn('flex items-center gap-2.5 w-full', className)}>
      <span className="text-[11px] text-[#A0A0A0] tabular-nums w-10 text-right shrink-0">
        {formatDurationMs(positionMs)}
      </span>
      <Slider
        aria-label="Seek track position"
        min={0}
        max={Math.max(durationMs, 1)}
        step={1000}
        value={Math.min(positionMs, Math.max(durationMs, 1))}
        disabled={disabled || durationMs <= 0}
        onChange={onSeek}
      />
      <span className="text-[11px] text-[#686868] tabular-nums w-10 shrink-0">
        {formatDurationMs(durationMs)}
      </span>
    </div>
  );
}
