import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface FlexProps extends HTMLAttributes<HTMLDivElement> {
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between';
  gap?: 'none' | 'xs' | 'sm' | 'md' | 'lg';
  wrap?: boolean;
}

const ALIGN = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch',
};

const JUSTIFY = {
  start: 'justify-start',
  center: 'justify-center',
  end: 'justify-end',
  between: 'justify-between',
};

const GAP = {
  none: 'gap-0',
  xs: 'gap-1',
  sm: 'gap-2',
  md: 'gap-4',
  lg: 'gap-6',
};

export function Flex({
  align = 'center',
  justify = 'start',
  gap = 'md',
  wrap = false,
  className,
  children,
  ...props
}: FlexProps) {
  return (
    <div
      className={cn('flex', ALIGN[align], JUSTIFY[justify], GAP[gap], wrap && 'flex-wrap', className)}
      {...props}
    >
      {children}
    </div>
  );
}
