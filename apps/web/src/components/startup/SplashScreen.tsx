import { Disc3 } from 'lucide-react';

export function SplashScreen() {
  return (
    <div
      role="status"
      aria-label="Loading RELAX"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#000000] text-[#FFFFFF] select-none"
    >
      <div className="flex flex-col items-center gap-5 animate-[fadeIn_0.5s_ease-out] motion-reduce:animate-none">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-black shadow-[0_0_40px_rgba(255,255,255,0.18)]">
          <Disc3 className="h-10 w-10" aria-hidden="true" />
        </div>
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold tracking-[0.26em] text-white">RELAX</h1>
          <p className="text-xs tracking-wide text-[#A0A0A0]">Music. Without distractions.</p>
        </div>
        <div className="mt-2 h-0.5 w-24 overflow-hidden rounded-full bg-[#222222]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}
