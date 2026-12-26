import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
}

export function Section({ title, subtitle, action, className, children, ...props }: SectionProps) {
  return (
    <section className={cn('space-y-4', className)} {...props}>
      {(title || subtitle || action) && (
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            {title && <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[#FFFFFF]">{title}</h2>}
            {subtitle && <p className="text-xs sm:text-sm text-[#A0A0A0] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
