import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface SidebarItemProps {
  label: string;
  icon: ReactNode;
  active?: boolean;
  collapsed?: boolean;
  onClick?: () => void;
  className?: string;
}

export function SidebarItem({
  label,
  icon,
  active = false,
  collapsed = false,
  onClick,
  className,
}: SidebarItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        'w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors duration-150 relax-focus-ring',
        active
          ? 'bg-[#191919] text-[#FFFFFF] border-l-2 border-[#FFFFFF]'
          : 'text-[#A0A0A0] hover:text-[#FFFFFF] hover:bg-[#101010] border-l-2 border-transparent',
        collapsed && 'justify-center px-2',
        className
      )}
    >
      <span className="shrink-0" aria-hidden="true">
        {icon}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );
}
