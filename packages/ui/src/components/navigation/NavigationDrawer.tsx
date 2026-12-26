import type { ReactNode } from 'react';
import { Drawer } from '../layout/Drawer';

export interface NavigationDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

export function NavigationDrawer({ open, onClose, title = 'RELAX', children }: NavigationDrawerProps) {
  return (
    <Drawer open={open} onClose={onClose} title={title} side="left">
      <nav aria-label="Navigation drawer" className="flex flex-col gap-1">
        {children}
      </nav>
    </Drawer>
  );
}
