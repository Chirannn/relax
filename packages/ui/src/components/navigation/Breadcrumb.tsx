import { ChevronRight } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 text-xs text-[#A0A0A0]', className)}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5 min-w-0">
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#686868] shrink-0" aria-hidden="true" />}
            {isLast || !item.onClick ? (
              <span className={cn('truncate', isLast ? 'text-[#FFFFFF] font-medium' : 'text-[#A0A0A0]')}>
                {item.label}
              </span>
            ) : (
              <button
                type="button"
                onClick={item.onClick}
                className="truncate hover:text-[#FFFFFF] transition-colors relax-focus-ring"
              >
                {item.label}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}
