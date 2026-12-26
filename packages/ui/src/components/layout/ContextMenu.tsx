import { useState, useEffect, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import type { DropdownItem } from './Dropdown';

export interface ContextMenuProps {
  items: DropdownItem[];
  children: ReactNode;
  className?: string;
}

export function ContextMenu({ items, children, className }: ContextMenuProps) {
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!coords) return;
    const close = () => setCoords(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [coords]);

  return (
    <div
      className={cn('relative', className)}
      onContextMenu={(e) => {
        e.preventDefault();
        setCoords({ x: e.clientX, y: e.clientY });
      }}
    >
      {children}
      {coords && (
        <div
          role="menu"
          style={{ top: coords.y, left: coords.x }}
          className="fixed z-50 min-w-[180px] bg-[#191919] border border-[#292929] py-1"
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                item.onSelect();
                setCoords(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm text-[#FFFFFF] hover:bg-[#222222] disabled:opacity-40"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
