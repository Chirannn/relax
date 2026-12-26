import type { InputHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  'aria-label': string;
}

export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  className,
  disabled,
  ...props
}: SliderProps) {
  const ratio = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const clampedRatio = Math.min(Math.max(ratio, 0), 100);

  return (
    <div className={cn('relative flex items-center w-full h-5 group', className)}>
      <div className="w-full h-1 bg-[#292929] relative overflow-hidden">
        <div className="h-full bg-[#FFFFFF] transition-all duration-75" style={{ width: `${clampedRatio}%` }} />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        {...props}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-3 w-3 bg-[#FFFFFF] -translate-x-1/2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
        style={{ left: `${clampedRatio}%` }}
      />
    </div>
  );
}
