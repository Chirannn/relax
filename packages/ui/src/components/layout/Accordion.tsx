import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface AccordionItem {
  id: string;
  title: string;
  content: ReactNode;
}

export interface AccordionProps {
  items: AccordionItem[];
  defaultOpenId?: string;
  className?: string;
}

export function Accordion({ items, defaultOpenId, className }: AccordionProps) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? null);

  return (
    <div className={cn('divide-y divide-[#292929] border-y border-[#292929]', className)}>
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="w-full flex items-center justify-between py-3.5 px-1 text-left text-sm font-medium text-[#FFFFFF] hover:text-[#A0A0A0] relax-focus-ring"
            >
              <span>{item.title}</span>
              <ChevronDown
                className={cn('h-4 w-4 text-[#A0A0A0] transition-transform duration-150', isOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {isOpen && <div className="pb-4 px-1 text-sm text-[#A0A0A0]">{item.content}</div>}
          </div>
        );
      })}
    </div>
  );
}
