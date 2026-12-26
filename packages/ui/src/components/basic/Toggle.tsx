import { cn } from '../../utils/cn';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Toggle({ checked, onChange, label, disabled = false, id, className }: ToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex items-center gap-3 relax-focus-ring disabled:opacity-40 disabled:pointer-events-none',
        className
      )}
    >
      <span
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center border transition-colors duration-150',
          checked ? 'bg-[#FFFFFF] border-[#FFFFFF]' : 'bg-[#191919] border-[#383838]'
        )}
      >
        <span
          className={cn(
            'inline-block h-3.5 w-3.5 transition-transform duration-150',
            checked ? 'translate-x-4 bg-[#000000]' : 'translate-x-0.5 bg-[#A0A0A0]'
          )}
        />
      </span>
      {label && <span className="text-sm text-[#FFFFFF]">{label}</span>}
    </button>
  );
}
