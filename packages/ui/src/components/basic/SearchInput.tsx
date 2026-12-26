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
    <div className={cn('relative flex items-center w-full', className)}>
      <Search className="h-4 w-4 text-[#686868] absolute left-3 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          'h-10 w-full bg-[#101010] border border-[#292929] pl-9 pr-9 text-sm text-[#FFFFFF]',
          'placeholder:text-[#686868] transition-colors duration-150',
          'hover:border-[#383838] focus:border-[#FFFFFF] focus:outline-none'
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
