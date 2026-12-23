/** Central flame illustration for the Current Streak card. */
export function FlameIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden fill="none">
      <defs>
        <radialGradient id="flame-glow" cx="50%" cy="62%" r="50%">
          <stop offset="0" stopColor="#FFD9A0" stopOpacity=".55" />
          <stop offset="1" stopColor="#FFD9A0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="flame-outer" x1="60" y1="8" x2="60" y2="132" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC97A" />
          <stop offset=".55" stopColor="#FFB65C" />
          <stop offset="1" stopColor="#F16B7C" />
        </linearGradient>
        <linearGradient id="flame-mid" x1="60" y1="46" x2="60" y2="128" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE7B8" />
          <stop offset="1" stopColor="#FFB65C" />
        </linearGradient>
        <linearGradient id="flame-core" x1="60" y1="78" x2="60" y2="126" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFF1D6" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="86" rx="58" ry="54" fill="url(#flame-glow)" />
      <path
        d="M60 8c4 18 22 30 30 48 9 20 4 44-9 58-6 7-13 12-21 12s-17-4-23-11C24 102 22 80 32 62c3 9 8 14 14 16-4-26 6-48 14-70Z"
        fill="url(#flame-outer)"
      />
      <path
        d="M60 46c3 13 15 21 19 34 5 15-1 31-10 39-3 3-6 5-9 5s-7-1-10-4c-9-8-13-24-6-37 2 6 6 9 10 10-3-17 2-33 6-47Z"
        fill="url(#flame-mid)"
      />
      <path
        d="M60 78c2 8 9 13 11 21 2 9-2 18-7 22-1 1-3 2-4 2s-3-1-4-2c-6-4-8-13-5-20 1 3 3 5 5 5-1-10 2-20 4-28Z"
        fill="url(#flame-core)"
      />
    </svg>
  );
}
