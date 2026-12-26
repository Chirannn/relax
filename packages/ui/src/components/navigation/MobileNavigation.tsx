import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface MobileNavEntry {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  onClick: () => void;
}

export interface MobileNavigationProps {
  items: MobileNavEntry[];
  className?: string;
}

export function MobileNavigation({ items, className }: MobileNavigationProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'w-full bg-[#000000] border-t border-[#292929] grid grid-flow-col auto-cols-fr pb-[env(safe-area-inset-bottom)]',
        className
      )}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          aria-current={item.active ? 'page' : undefined}
          className={cn(
            'flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[11px] font-medium relax-focus-ring',
            item.active ? 'text-[#FFFFFF]' : 'text-[#686868] hover:text-[#A0A0A0]'
          )}
        >
          <span aria-hidden="true">{item.icon}</span>
          <span className="truncate max-w-full px-1">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
