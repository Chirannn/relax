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
        'p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_16px_36px_-18px_rgba(0,0,0,0.9)]',
        elevated
          ? 'bg-gradient-to-b from-[#1d1d1d] to-[#131313]'
          : 'bg-gradient-to-b from-[#141414] to-[#0b0b0b]',
        bordered && 'border border-white/[0.09]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
