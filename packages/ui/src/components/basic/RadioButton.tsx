import type { InputHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface RadioButtonProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
}

export function RadioButton({ label, checked, id, className, disabled, ...props }: RadioButtonProps) {
  const radioId = id ?? (label ? `rad-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <label
      htmlFor={radioId}
      className={cn(
        'inline-flex items-center gap-2.5 text-sm text-[#FFFFFF] cursor-pointer select-none min-h-[44px] sm:min-h-0',
        disabled && 'opacity-40 cursor-not-allowed',
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center h-4 w-4 shrink-0">
        <input
          id={radioId}
          type="radio"
          checked={checked}
          disabled={disabled}
          className="peer sr-only"
          {...props}
        />
        <span
          className={cn(
            'h-4 w-4 rounded-full border border-[#383838] bg-[#101010] flex items-center justify-center transition-colors',
            'peer-checked:border-[#FFFFFF] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#FFFFFF] peer-focus-visible:outline-offset-2'
          )}
        >
          {checked && <span className="h-2 w-2 rounded-full bg-[#FFFFFF]" />}
        </span>
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}
