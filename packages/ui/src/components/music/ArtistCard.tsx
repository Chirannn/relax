import { cn } from '../../utils/cn';
import { ArtistPoster } from './ArtistPoster';

export interface ArtistCardProps {
  id: string;
  name: string;
  subtitle?: string;
  imageUrl?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}

export function ArtistCard({ id, name, subtitle = 'Artist', imageUrl, onSelect, className }: ArtistCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(id)}
      className={cn(
        'w-full text-center bg-[#101010] border border-[#292929] p-4 transition-colors',
        'hover:bg-[#191919] hover:border-[#383838] relax-focus-ring',
        className
      )}
    >
      <div className="mx-auto w-28 sm:w-32 mb-3">
        <ArtistPoster src={imageUrl} artistName={name} variant="circle" />
      </div>
      <h3 className="text-sm font-medium text-[#FFFFFF] truncate">{name}</h3>
      <p className="text-xs text-[#A0A0A0] truncate mt-0.5">{subtitle}</p>
    </button>
  );
}
