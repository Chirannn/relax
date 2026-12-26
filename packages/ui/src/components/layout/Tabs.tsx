import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export function Tabs({ items, activeId, onChange, className }: TabsProps) {
  const activeTab = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className={cn('w-full', className)}>
      <div role="tablist" className="flex border-b border-[#292929] gap-1 overflow-x-auto">
        {items.map((item) => {
          const isSelected = item.id === activeTab?.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onChange(item.id)}
              className={cn(
                'px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors relax-focus-ring',
                isSelected
                  ? 'border-[#FFFFFF] text-[#FFFFFF]'
                  : 'border-transparent text-[#A0A0A0] hover:text-[#FFFFFF]'
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeTab && (
        <div role="tabpanel" className="pt-4">
          {activeTab.content}
        </div>
      )}
    </div>
  );
}
