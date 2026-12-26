import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, id, className, ...props },
  ref
) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-[#A0A0A0] uppercase tracking-wider">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={cn(
          'h-10 w-full bg-[#101010] border border-[#292929] px-3 text-sm text-[#FFFFFF]',
          'placeholder:text-[#686868] transition-colors duration-150',
          'hover:border-[#383838] focus:border-[#FFFFFF] focus:outline-none',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          error && 'border-[#FFFFFF]',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-[#FFFFFF]" role="alert">{error}</p>}
      {!error && hint && <p className="text-xs text-[#686868]">{hint}</p>}
    </div>
  );
});
