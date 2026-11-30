// Inline SVG Christmas illustrations (no external assets needed)
export const Tree = ({ size = 130 }) => (
  <svg width={size} height={size * 1.25} viewBox="0 0 120 150" aria-hidden="true">
    <polygon points="60,6 22,56 98,56" fill="#1d6e3d" /><polygon points="60,32 14,92 106,92" fill="#16602f" /><polygon points="60,64 8,130 112,130" fill="#14532D" />
    <rect x="52" y="130" width="16" height="18" fill="#6b3f1d" />
    <polygon points="60,0 63,8 72,8 65,13 68,21 60,16 52,21 55,13 48,8 57,8" fill="#D4AF37" />
    {[[48, 44, '#A61B29'], [72, 52, '#D4AF37'], [40, 80, '#D4AF37'], [66, 82, '#A61B29'], [84, 100, '#D4AF37'], [30, 112, '#A61B29'], [58, 112, '#D4AF37']].map(([x, y, f], i) => <circle key={i} cx={x} cy={y} r="5" fill={f} />)}
  </svg>
);
export const Santa = ({ size = 150 }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <path d="M22 54 Q60 -14 98 54 Z" fill="#A61B29" /><circle cx="60" cy="6" r="9" fill="#FFFDF7" /><rect x="20" y="48" width="80" height="14" rx="7" fill="#FFFDF7" />
    <circle cx="60" cy="72" r="28" fill="#f6c9a3" />
    <path d="M30 76 Q34 112 60 114 Q86 112 90 76 Q76 92 60 90 Q44 92 30 76Z" fill="#FFFDF7" />
    <ellipse cx="60" cy="82" rx="12" ry="7" fill="#FFFDF7" /><circle cx="60" cy="72" r="5" fill="#e59b8a" />
    <circle cx="48" cy="66" r="3" fill="#2b2420" /><circle cx="72" cy="66" r="3" fill="#2b2420" /><path d="M52 86 Q60 92 68 86" stroke="#A61B29" strokeWidth="3" fill="none" strokeLinecap="round" />
  </svg>
);
export const Snowman = ({ size = 110 }) => (
  <svg width={size} height={size * 1.4} viewBox="0 0 100 140" aria-hidden="true">
    <circle cx="50" cy="104" r="32" fill="#fff" /><circle cx="50" cy="60" r="24" fill="#fff" /><circle cx="50" cy="28" r="17" fill="#fff" />
    <rect x="34" y="6" width="32" height="8" fill="#222" /><rect x="40" y="-6" width="20" height="14" fill="#222" />
    <circle cx="44" cy="25" r="2.5" fill="#222" /><circle cx="56" cy="25" r="2.5" fill="#222" /><polygon points="50,29 66,33 50,35" fill="#e8771f" />
    <rect x="34" y="42" width="32" height="7" rx="3" fill="#A61B29" /><circle cx="50" cy="66" r="3" fill="#222" /><circle cx="50" cy="82" r="3" fill="#222" />
    <line x1="26" y1="60" x2="6" y2="48" stroke="#6b3f1d" strokeWidth="3" /><line x1="74" y1="60" x2="94" y2="48" stroke="#6b3f1d" strokeWidth="3" />
  </svg>
);
export const Gift = ({ size = 80, color = '#A61B29' }) => (
  <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
    <rect x="8" y="30" width="64" height="44" rx="4" fill={color} /><rect x="4" y="22" width="72" height="14" rx="4" fill={color} opacity=".9" />
    <rect x="35" y="22" width="10" height="52" fill="#D4AF37" /><path d="M40 22 C20 0 8 18 40 22 C72 18 60 0 40 22Z" fill="#D4AF37" />
  </svg>
);
export const Reindeer = ({ size = 120 }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <path d="M38 34 L30 8 M30 8 L20 16 M30 8 L38 4 M82 34 L90 8 M90 8 L100 16 M90 8 L82 4" stroke="#6b3f1d" strokeWidth="5" strokeLinecap="round" fill="none" />
    <ellipse cx="60" cy="58" rx="30" ry="34" fill="#a9703a" /><ellipse cx="60" cy="86" rx="16" ry="14" fill="#e8c9a0" />
    <circle cx="48" cy="52" r="4" fill="#222" /><circle cx="72" cy="52" r="4" fill="#222" /><circle cx="60" cy="82" r="8" fill="#A61B29" />
  </svg>
);
export const Ornament = ({ size = 40, color = '#A61B29' }) => (
  <svg width={size} height={size * 1.2} viewBox="0 0 40 48" aria-hidden="true"><rect x="17" y="0" width="6" height="8" fill="#D4AF37" /><circle cx="20" cy="28" r="17" fill={color} /><path d="M8 24 Q20 14 32 24" stroke="#D4AF37" strokeWidth="3" fill="none" /></svg>
);
export const GiftPlaceholder = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' fill='#F8F1E5'/><rect x='16' y='34' width='48' height='34' rx='3' fill='#A61B29'/><rect x='12' y='26' width='56' height='12' rx='3' fill='#c0303e'/><rect x='36' y='26' width='8' height='42' fill='#D4AF37'/><path d='M40 26C26 8 16 22 40 26C64 22 54 8 40 26Z' fill='#D4AF37'/></svg>`);
