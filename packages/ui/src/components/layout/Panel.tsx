import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  bordered?: boolean;
}

export function Panel({ elevated = false, bordered = true, className, children, ...props }: PanelProps) {
  return (
    <div
      className={cn(
        'p-4 sm:p-6',
        elevated ? 'bg-[#191919]' : 'bg-[#101010]',
        bordered && 'border border-[#292929]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
