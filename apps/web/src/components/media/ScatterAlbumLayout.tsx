import type { CSSProperties, ReactNode } from 'react';

interface ScatterSlot {
  rotateClass: string;
  offsetClass: string;
  overlapClass: string;
  zClass: string;
}

const SCATTER_SLOTS: readonly ScatterSlot[] = [
  { rotateClass: 'sm:-rotate-[2.1deg]', offsetClass: 'sm:translate-y-0', overlapClass: '', zClass: 'z-[1]' },
  { rotateClass: 'sm:rotate-[1.7deg]', offsetClass: 'sm:translate-y-3', overlapClass: 'md:-ml-2', zClass: 'z-[2]' },
  { rotateClass: 'sm:-rotate-[1.3deg]', offsetClass: 'sm:-translate-y-1', overlapClass: 'md:-ml-1.5', zClass: 'z-[1]' },
  { rotateClass: 'sm:rotate-[2.2deg]', offsetClass: 'sm:translate-y-2', overlapClass: 'md:-ml-2', zClass: 'z-[3]' },
  { rotateClass: 'sm:-rotate-[2.4deg]', offsetClass: 'sm:-translate-y-1.5', overlapClass: 'md:-ml-1.5', zClass: 'z-[2]' },
  { rotateClass: 'sm:rotate-[1.4deg]', offsetClass: 'sm:translate-y-2.5', overlapClass: 'md:-ml-2', zClass: 'z-[1]' },
];

function stableSlotIndex(id: string, index: number): number {
  let hash = index;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 997;
  }
  return Math.abs(hash + index) % SCATTER_SLOTS.length;
}

export interface ScatterAlbumLayoutProps<T> {
  items: T[];
  getKey: (item: T) => string;
  isActive?: (item: T) => boolean;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
}

export function ScatterAlbumLayout<T>({
  items,
  getKey,
  isActive,
  renderItem,
  className = '',
}: ScatterAlbumLayoutProps<T>) {
  return (
    <div
      className={`flex flex-wrap items-start justify-center sm:justify-start gap-4 sm:gap-5 px-1 py-4 overflow-visible ${className}`}
    >
      {items.map((item, idx) => {
        const key = getKey(item);
        const slot = SCATTER_SLOTS[stableSlotIndex(key, idx)];
        const active = isActive?.(item) ?? false;

        return (
          <div
            key={key}
            style={{ '--stagger-index': idx } as CSSProperties}
            className={`relax-scatter-item relax-stagger-in relative w-[152px] sm:w-[178px] md:w-[188px] shrink-0 transition-transform duration-300 ease-out will-change-transform motion-reduce:transform-none motion-reduce:transition-none ${
              active ? 'rotate-0 translate-y-0 z-20' : `${slot.rotateClass} ${slot.offsetClass} ${slot.zClass}`
            } ${idx > 0 ? slot.overlapClass : ''} hover:rotate-0 hover:-translate-y-2 hover:scale-[1.03] hover:z-30`}
          >
            {renderItem(item, idx)}
          </div>
        );
      })}
    </div>
  );
}
