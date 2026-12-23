/** Golden trophy with colourful confetti for the achievement celebration. */
export function TrophyIllustration({ className }: { className?: string }) {
  const confetti = [
    { x: 22, y: 40, w: 10, h: 4, r: -30, c: "#6C5CE7" },
    { x: 48, y: 18, w: 8, h: 8, r: 0, c: "#65C69A", round: true },
    { x: 196, y: 30, w: 12, h: 4, r: 40, c: "#F16B7C" },
    { x: 220, y: 70, w: 8, h: 8, r: 0, c: "#FFB65C", round: true },
    { x: 14, y: 110, w: 6, h: 6, r: 0, c: "#6496F5", round: true },
    { x: 34, y: 150, w: 12, h: 4, r: 20, c: "#FFB65C" },
    { x: 208, y: 140, w: 10, h: 4, r: -25, c: "#6496F5" },
    { x: 230, y: 112, w: 6, h: 6, r: 0, c: "#8B7CF6", round: true },
    { x: 70, y: 6, w: 10, h: 4, r: 60, c: "#F16B7C" },
    { x: 170, y: 8, w: 7, h: 7, r: 0, c: "#6496F5", round: true },
    { x: 150, y: 22, w: 10, h: 4, r: -50, c: "#65C69A" },
    { x: 92, y: 26, w: 6, h: 6, r: 0, c: "#FFB65C", round: true },
    { x: 6, y: 74, w: 10, h: 4, r: 70, c: "#65C69A" },
    { x: 240, y: 40, w: 6, h: 6, r: 0, c: "#65C69A", round: true },
    { x: 186, y: 182, w: 8, h: 8, r: 0, c: "#F16B7C", round: true },
    { x: 52, y: 186, w: 10, h: 4, r: -40, c: "#8B7CF6" },
  ];
  return (
    <svg viewBox="0 0 250 230" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="cup" x1="80" y1="40" x2="170" y2="150" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE29A" />
          <stop offset=".45" stopColor="#FFC94D" />
          <stop offset="1" stopColor="#F2A322" />
        </linearGradient>
        <linearGradient id="cup-shade" x1="125" y1="40" x2="170" y2="140" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F2A322" stopOpacity="0" />
          <stop offset="1" stopColor="#D9861A" stopOpacity=".55" />
        </linearGradient>
        <linearGradient id="base" x1="90" y1="170" x2="160" y2="205" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5B4BD8" />
          <stop offset="1" stopColor="#3B2FA8" />
        </linearGradient>
        <radialGradient id="halo" cx="50%" cy="45%" r="50%">
          <stop stopColor="#8B7CF6" stopOpacity=".45" />
          <stop offset="1" stopColor="#8B7CF6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="125" cy="100" r="98" fill="url(#halo)" />
      <ellipse cx="125" cy="212" rx="62" ry="8" fill="#0d0a2e" opacity=".35" />
      {/* handles */}
      <path d="M86 62H64c0 26 12 42 34 46" stroke="#FFC94D" strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M164 62h22c0 26-12 42-34 46" stroke="#F2A322" strokeWidth="9" strokeLinecap="round" fill="none" />
      {/* cup */}
      <path d="M82 44h86v34c0 30-19 52-43 52S82 108 82 78V44Z" fill="url(#cup)" />
      <path d="M125 44h43v34c0 30-19 52-43 52V44Z" fill="url(#cup-shade)" />
      <rect x="78" y="38" width="94" height="12" rx="6" fill="#FFD56B" />
      <path d="M97 58c0 18 6 32 16 40" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
      {/* star */}
      <path
        d="m125 62 5.3 10.8 11.9 1.7-8.6 8.4 2 11.8L125 89.1l-10.6 5.6 2-11.8-8.6-8.4 11.9-1.7L125 62Z"
        fill="#fff"
        fillOpacity=".92"
      />
      {/* stem + base */}
      <path d="M115 128h20l4 26h-28l4-26Z" fill="#F2A322" />
      <rect x="100" y="152" width="50" height="12" rx="4" fill="#FFC94D" />
      <rect x="90" y="164" width="70" height="40" rx="9" fill="url(#base)" />
      <rect x="106" y="178" width="38" height="12" rx="4" fill="#FFC94D" fillOpacity=".85" />
      {confetti.map((p, i) =>
        p.round ? (
          <circle key={i} cx={p.x} cy={p.y} r={p.w / 2} fill={p.c} />
        ) : (
          <rect
            key={i}
            x={p.x}
            y={p.y}
            width={p.w}
            height={p.h}
            rx="1.5"
            fill={p.c}
            transform={`rotate(${p.r} ${p.x + p.w / 2} ${p.y + p.h / 2})`}
          />
        ),
      )}
    </svg>
  );
}
