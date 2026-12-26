import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { Spinner } from './Spinner';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-gradient-to-b from-[#FFFFFF] to-[#E6E6E6] text-[#000000] border border-[#FFFFFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_14px_rgba(255,255,255,0.08)] hover:from-[#F2F2F2] hover:to-[#D8D8D8] active:translate-y-px',
  secondary:
    'bg-gradient-to-b from-[#1E1E1E] to-[#131313] text-[#FFFFFF] border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:from-[#262626] hover:to-[#191919] hover:border-white/[0.18] active:translate-y-px',
  outline:
    'bg-white/[0.02] text-[#FFFFFF] border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-white/[0.07] hover:border-white/[0.3] active:translate-y-px',
  ghost: 'bg-transparent text-[#A0A0A0] border border-transparent hover:text-[#FFFFFF] hover:bg-white/[0.06]',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-6 text-base gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150',
        'relax-focus-ring select-none whitespace-nowrap',
        'disabled:opacity-40 disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}
