import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface TextButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md';
}

export function TextButton({
  size = 'md',
  className,
  type = 'button',
  children,
  ...props
}: TextButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center font-medium text-[#A0A0A0] hover:text-[#FFFFFF] transition-colors duration-150',
        'relax-focus-ring underline-offset-4 hover:underline disabled:text-[#505050] disabled:pointer-events-none',
        size === 'sm' ? 'text-xs' : 'text-sm',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
