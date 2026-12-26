import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface TopNavigationProps {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function TopNavigation({ left, center, right, className }: TopNavigationProps) {
  return (
    <header
      className={cn(
        'h-16 w-full bg-[#000000]/95 border-b border-[#292929] px-4 sm:px-6 flex items-center justify-between gap-4',
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">{left}</div>
      {center && <div className="flex-1 max-w-xl hidden sm:block">{center}</div>}
      <div className="flex items-center gap-2 shrink-0">{right}</div>
    </header>
  );
}
