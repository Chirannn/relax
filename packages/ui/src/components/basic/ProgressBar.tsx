import { cn } from '../../utils/cn';

export interface ProgressBarProps {
  value: number;
  max?: number;
  'aria-label'?: string;
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  'aria-label': ariaLabel = 'Progress',
  className,
}: ProgressBarProps) {
  const percent = max > 0 ? Math.min(Math.max((value / max) * 100, 0), 100) : 0;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-1 w-full bg-[#292929] overflow-hidden', className)}
    >
      <div className="h-full bg-[#FFFFFF] transition-all duration-150" style={{ width: `${percent}%` }} />
    </div>
  );
}
