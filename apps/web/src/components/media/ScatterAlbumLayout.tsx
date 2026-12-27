import type { CSSProperties, ReactNode } from 'react';

interface ScatterSlot {
  rotateDeg: number;
  translateX: number;
  translateY: number;
  zIndex: number;
}

const SCATTER_SLOTS: readonly ScatterSlot[] = [
  { rotateDeg: -5.4, translateX: -2, translateY: 0, zIndex: 2 },
  { rotateDeg: 4.8, translateX: 4, translateY: 14, zIndex: 3 },
  { rotateDeg: -3.2, translateX: -4, translateY: -6, zIndex: 1 },
  { rotateDeg: 5.8, translateX: 2, translateY: 10, zIndex: 4 },
  { rotateDeg: -5.9, translateX: -3, translateY: 16, zIndex: 2 },
  { rotateDeg: 3.6, translateX: 5, translateY: -4, zIndex: 3 },
  { rotateDeg: -4.1, translateX: 0, translateY: 12, zIndex: 1 },
  { rotateDeg: 5.1, translateX: -2, translateY: 4, zIndex: 2 },
];

function stableSlotIndex(id: string, index: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 997;
  }
  const parity = index % 2;
  const pairOffset = ((hash + Math.floor(index / 2)) % 4) * 2;
  return (parity + pairOffset) % SCATTER_SLOTS.length;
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
  renderItem,
  className = '',
}: ScatterAlbumLayoutProps<T>) {
  return (
    <div
      className={`flex flex-wrap items-start justify-center sm:justify-start gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-7 px-3 py-5 overflow-x-clip ${className}`}
    >
      {items.map((item, idx) => {
        const key = getKey(item);
        const slot = SCATTER_SLOTS[stableSlotIndex(key, idx)];

        const scatterStyle: CSSProperties = {
          '--stagger-index': idx,
          '--scatter-transform': `translate3d(${slot.translateX}px, ${slot.translateY}px, 0) rotate(${slot.rotateDeg}deg)`,
          zIndex: slot.zIndex,
        } as CSSProperties;

        return (
          <div
            key={key}
            style={scatterStyle}
            className="relax-scatter-item relative w-[132px] sm:w-[148px] md:w-[156px] shrink-0 transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none"
          >
            {renderItem(item, idx)}
          </div>
        );
      })}
    </div>
  );
}
