const SCATTERED_CARDS = [
  { title: 'The Man Who Sold The World', artist: 'Nirvana', top: '4%', left: '62%', rotate: '-4deg', delay: '0s' },
  { title: 'Hometown', artist: 'Twenty One Pilots', top: '2%', left: '34%', rotate: '7deg', delay: '0.2s' },
  { title: 'Trapdoor', artist: 'Twenty One Pilots', top: '6%', left: '8%', rotate: '-8deg', delay: '0.4s' },
  { title: "Don't Speak", artist: 'No Doubt', top: '31%', left: '48%', rotate: '5deg', delay: '0.1s' },
  { title: "Don't Cry (Original)", artist: "Guns N' Roses", top: '34%', left: '3%', rotate: '-6deg', delay: '0.3s' },
  { title: 'Superman', artist: 'Eminem', top: '46%', left: '72%', rotate: '9deg', delay: '0.5s' },
  { title: 'Creep', artist: 'Radiohead', top: '62%', left: '36%', rotate: '-10deg', delay: '0.25s' },
  { title: 'Leave the City', artist: 'Twenty One Pilots', top: '58%', left: '56%', rotate: '6deg', delay: '0.35s' },
  { title: 'Nymphetamine Fix', artist: 'Cradle Of Filth', top: '72%', left: '16%', rotate: '-5deg', delay: '0.15s' },
  { title: 'Always', artist: 'Bon Jovi', top: '76%', left: '-2%', rotate: '4deg', delay: '0.45s' },
];

export function ScatteredBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none z-0 opacity-25"
    >
      {SCATTERED_CARDS.map((card) => (
        <div
          key={card.title}
          style={{
            top: card.top,
            left: card.left,
            transform: `rotate(${card.rotate})`,
          }}
          className="absolute w-44 sm:w-52 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#161616]/95 to-[#090909]/95 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.06)]"
        >
          <div className="relax-vinyl-grooves aspect-square w-full rounded-lg border border-white/[0.07] bg-[#0a0a0a] mb-2.5 flex items-center justify-center relative overflow-hidden">
            <div className="h-11 w-11 rounded-full border border-white/15 bg-gradient-to-br from-[#2a2a2a] to-[#111111] flex items-center justify-center shadow-inner">
              <div className="h-2.5 w-2.5 rounded-full bg-[#050505] border border-white/25" />
            </div>
          </div>
          <p className="text-[11px] font-semibold text-[#e5e5e5] truncate">{card.title}</p>
          <p className="text-[10px] text-[#8a8a8a] truncate">{card.artist}</p>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="h-1.5 w-16 rounded-full bg-[#2a2a2a]" />
            <span className="h-6 w-6 rounded-full bg-[#e5e5e5] flex items-center justify-center">
              <span className="h-2 w-2 bg-[#0a0a0a] rounded-xs" />
            </span>
          </div>
        </div>
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/55 to-black/85" />
    </div>
  );
}
