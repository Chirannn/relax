import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface NavigationItemProps {
  label: string;
  icon?: ReactNode;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}

export function NavigationItem({
  label,
  icon,
  active = false,
  onClick,
  className,
}: NavigationItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium transition-colors duration-150 relax-focus-ring min-h-[44px] sm:min-h-0',
        active ? 'text-[#FFFFFF] bg-[#191919]' : 'text-[#A0A0A0] hover:text-[#FFFFFF]',
        className
      )}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{label}</span>
    </button>
  );
}
