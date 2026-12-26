import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, error, id, className, rows = 4, ...props },
  ref
) {
  const areaId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={areaId} className="text-xs font-medium text-[#A0A0A0] uppercase tracking-wider">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={areaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cn(
          'w-full bg-[#101010] border border-[#292929] p-3 text-sm text-[#FFFFFF]',
          'placeholder:text-[#686868] transition-colors duration-150 resize-y',
          'hover:border-[#383838] focus:border-[#FFFFFF] focus:outline-none',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-[#FFFFFF]" role="alert">{error}</p>}
    </div>
  );
});
