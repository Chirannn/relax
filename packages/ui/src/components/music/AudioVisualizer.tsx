import { cn } from '../../utils/cn';

export interface AudioVisualizerProps {
  levels?: number[];
  isPlaying?: boolean;
  barCount?: number;
  className?: string;
}

export function AudioVisualizer({
  levels,
  isPlaying = false,
  barCount = 16,
  className,
}: AudioVisualizerProps) {
  const bars =
    levels && levels.length > 0
      ? levels.slice(0, barCount)
      : Array.from({ length: barCount }, (_, idx) => (isPlaying ? ((idx % 4) + 1) * 0.22 : 0.1));

  return (
    <div
      role="img"
      aria-label={isPlaying ? 'Audio visualizer active' : 'Audio visualizer idle'}
      className={cn('flex items-end gap-0.5 h-8 px-1', className)}
    >
      {bars.map((level, index) => {
        const clamped = Math.min(Math.max(level, 0.08), 1);
        return (
          <span
            key={index}
            className={cn(
              'w-1 bg-[#FFFFFF] transition-all duration-150',
              !isPlaying && 'bg-[#505050]'
            )}
            style={{ height: `${Math.round(clamped * 100)}%` }}
          />
        );
      })}
    </div>
  );
}
