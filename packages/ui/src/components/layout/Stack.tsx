import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface StackProps extends HTMLAttributes<HTMLDivElement> {
  gap?: 'none' | 'xs' | 'sm' | 'md' | 'lg';
}

const GAP_CLASSES: Record<NonNullable<StackProps['gap']>, string> = {
  none: 'gap-0',
  xs: 'gap-1',
  sm: 'gap-2',
  md: 'gap-4',
  lg: 'gap-6',
};

export function Stack({ gap = 'md', className, children, ...props }: StackProps) {
  return (
    <div className={cn('flex flex-col', GAP_CLASSES[gap], className)} {...props}>
      {children}
    </div>
  );
}
