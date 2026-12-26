import { Search, X } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';
import { IconButton } from './IconButton';

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  value: string;
  onValueChange: (value: string) => void;
  onClear?: () => void;
}

export function SearchInput({
  value,
  onValueChange,
  onClear,
  placeholder = 'Search...',
  className,
  ...props
}: SearchInputProps) {
  return (
    <div className="relative flex items-center w-full">
      <Search className="h-4 w-4 text-[#787878] absolute left-3.5 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          'h-10 w-full rounded-full bg-[#090909]/95 border border-white/[0.11] pl-10 pr-10 text-sm text-[#FFFFFF]',
          'shadow-[inset_0_2px_6px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.05)]',
          'placeholder:text-[#686868] transition-all duration-150',
          'hover:border-white/[0.22] focus:border-white/45 focus:bg-[#0d0d0d] focus:outline-none',
          '[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
          className
        )}
        {...props}
      />
      {value.length > 0 && (
        <IconButton
          aria-label="Clear search"
          size="sm"
          className="absolute right-1 h-8 w-8"
          icon={<X className="h-3.5 w-3.5" />}
          onClick={() => {
            onValueChange('');
            onClear?.();
          }}
        />
      )}
    </div>
  );
}
