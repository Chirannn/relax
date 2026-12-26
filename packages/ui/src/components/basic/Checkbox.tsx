import { Check } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
}

export function Checkbox({ label, checked, id, className, disabled, ...props }: CheckboxProps) {
  const boxId = id ?? (label ? `chk-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <label
      htmlFor={boxId}
      className={cn(
        'inline-flex items-center gap-2.5 text-sm text-[#FFFFFF] cursor-pointer select-none min-h-[44px] sm:min-h-0',
        disabled && 'opacity-40 cursor-not-allowed',
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center h-4 w-4 shrink-0">
        <input
          id={boxId}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          className="peer sr-only"
          {...props}
        />
        <span
          className={cn(
            'h-4 w-4 border border-[#383838] bg-[#101010] flex items-center justify-center transition-colors',
            'peer-checked:bg-[#FFFFFF] peer-checked:border-[#FFFFFF] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#FFFFFF] peer-focus-visible:outline-offset-2'
          )}
        >
          {checked && <Check className="h-3 w-3 text-[#000000]" strokeWidth={3} />}
        </span>
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}
