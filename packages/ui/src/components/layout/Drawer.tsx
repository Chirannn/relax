import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { IconButton } from '../basic/IconButton';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  side?: 'left' | 'right' | 'bottom';
  children: ReactNode;
  className?: string;
}

const SIDE_CLASSES: Record<NonNullable<DrawerProps['side']>, string> = {
  left: 'inset-y-0 left-0 w-72 max-w-[85vw] border-r',
  right: 'inset-y-0 right-0 w-80 max-w-[85vw] border-l',
  bottom: 'inset-x-0 bottom-0 max-h-[85vh] border-t',
};

export function Drawer({
  open,
  onClose,
  title,
  side = 'left',
  children,
  className,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80" onClick={onClose} role="presentation">
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Drawer'}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'fixed bg-[#101010] border-[#292929] text-[#FFFFFF] flex flex-col overflow-y-auto',
          SIDE_CLASSES[side],
          className
        )}
      >
        <div className="flex items-center justify-between border-b border-[#292929] px-4 py-3">
          {title ? <h2 className="text-sm font-semibold tracking-tight">{title}</h2> : <span />}
          <IconButton
            aria-label="Close drawer"
            size="sm"
            icon={<X className="h-4 w-4" />}
            onClick={onClose}
          />
        </div>
        <div className="flex-1 p-4">{children}</div>
      </aside>
    </div>
  );
}
