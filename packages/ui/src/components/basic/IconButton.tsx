import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  icon: ReactNode;
  variant?: 'ghost' | 'surface' | 'outline' | 'solid';
  size?: 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<NonNullable<IconButtonProps['variant']>, string> = {
  ghost: 'bg-transparent text-[#A0A0A0] hover:text-[#FFFFFF] hover:bg-[#191919]',
  surface: 'bg-[#191919] text-[#FFFFFF] border border-[#292929] hover:bg-[#222222]',
  outline: 'bg-transparent text-[#FFFFFF] border border-[#383838] hover:bg-[#191919]',
  solid: 'bg-[#FFFFFF] text-[#000000] hover:bg-[#E0E0E0]',
};

const SIZE_CLASSES: Record<NonNullable<IconButtonProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-11 w-11',
};

export function IconButton({
  icon,
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center transition-colors duration-150',
        'relax-focus-ring shrink-0 disabled:opacity-40 disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {icon}
    </button>
  );
}
