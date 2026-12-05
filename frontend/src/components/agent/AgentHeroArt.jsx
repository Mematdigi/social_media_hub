// components/agent/AgentHeroArt.jsx — 🆕 decorative illustration for the AI Agent welcome screen
// Pure SVG (no image download), scales to its container. Hidden from screen readers.
import React from 'react';

export const AgentHeroArt = ({ className = '' }) => (
  <svg viewBox="0 0 420 300" className={className} aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="ah-body" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E9E4FF" />
      </linearGradient>
      <linearGradient id="ah-visor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2A2470" />
        <stop offset="1" stopColor="#120E3A" />
      </linearGradient>
      <linearGradient id="ah-accent" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6366F1" />
        <stop offset="0.55" stopColor="#A855F7" />
        <stop offset="1" stopColor="#EC4899" />
      </linearGradient>
      <linearGradient id="ah-card" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="1" stopColor="#EEE9FF" stopOpacity="0.85" />
      </linearGradient>
      <radialGradient id="ah-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#C4B5FD" stopOpacity="0.75" />
        <stop offset="1" stopColor="#C4B5FD" stopOpacity="0" />
      </radialGradient>
      <filter id="ah-shadow" x="-20%" y="-20%" width="140%" height="160%">
        <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#6D28D9" floodOpacity="0.22" />
      </filter>
    </defs>

    {/* glow + orbit ring */}
    <ellipse cx="230" cy="160" rx="170" ry="120" fill="url(#ah-glow)" />
    <ellipse cx="230" cy="236" rx="150" ry="30" fill="none" stroke="url(#ah-accent)" strokeOpacity="0.45" strokeWidth="2.5" />
    <ellipse cx="230" cy="236" rx="118" ry="20" fill="none" stroke="#F0ABFC" strokeOpacity="0.5" strokeWidth="1.5" />

    {/* sparkles */}
    {[[70, 70, 9], [372, 52, 11], [392, 168, 7], [118, 34, 6], [330, 250, 6]].map(([x, y, s], i) => (
      <path key={i} d={`M${x} ${y - s} L${x + s * 0.28} ${y - s * 0.28} L${x + s} ${y} L${x + s * 0.28} ${y + s * 0.28} L${x} ${y + s} L${x - s * 0.28} ${y + s * 0.28} L${x - s} ${y} L${x - s * 0.28} ${y - s * 0.28} Z`} fill="#A78BFA" opacity={0.75 - i * 0.08} />
    ))}

    {/* floating card: image */}
    <g filter="url(#ah-shadow)" transform="rotate(-8 112 92)">
      <rect x="72" y="58" width="80" height="66" rx="14" fill="url(#ah-card)" stroke="#DDD6FE" />
      <rect x="84" y="70" width="56" height="42" rx="8" fill="#EDE9FE" />
      <circle cx="98" cy="83" r="5" fill="#A78BFA" />
      <path d="M86 108 L104 92 L116 102 L124 95 L138 108 Z" fill="#8B5CF6" />
    </g>

    {/* floating card: video */}
    <g filter="url(#ah-shadow)" transform="rotate(-10 96 200)">
      <rect x="56" y="168" width="84" height="62" rx="14" fill="url(#ah-accent)" />
      <path d="M90 186 L112 199 L90 212 Z" fill="#FFFFFF" />
    </g>

    {/* floating card: calendar */}
    <g filter="url(#ah-shadow)" transform="rotate(9 352 120)">
      <rect x="318" y="88" width="72" height="68" rx="14" fill="url(#ah-card)" stroke="#DDD6FE" />
      <rect x="318" y="88" width="72" height="18" rx="9" fill="url(#ah-accent)" />
      <rect x="333" y="82" width="5" height="12" rx="2.5" fill="#7C3AED" />
      <rect x="370" y="82" width="5" height="12" rx="2.5" fill="#7C3AED" />
      {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => (
        <rect key={`${r}-${c}`} x={328 + c * 14} y={114 + r * 12} width="9" height="7" rx="2" fill={r === 1 && c === 2 ? '#EC4899' : '#C4B5FD'} />
      )))}
    </g>

    {/* robot */}
    <g filter="url(#ah-shadow)">
      {/* body */}
      <path d="M190 200 C190 176 206 164 232 164 C258 164 274 176 274 200 L274 226 C274 236 266 242 256 242 L208 242 C198 242 190 236 190 226 Z" fill="url(#ah-body)" stroke="#DDD6FE" />
      <circle cx="232" cy="206" r="9" fill="url(#ah-accent)" />
      <circle cx="232" cy="206" r="4" fill="#FFFFFF" opacity="0.9" />
      {/* waving arm */}
      <path d="M190 192 C170 186 160 170 166 152" fill="none" stroke="url(#ah-body)" strokeWidth="16" strokeLinecap="round" />
      <path d="M190 192 C170 186 160 170 166 152" fill="none" stroke="#DDD6FE" strokeWidth="1" strokeLinecap="round" />
      <circle cx="166" cy="148" r="10" fill="url(#ah-body)" stroke="#DDD6FE" />
      {/* other arm */}
      <path d="M274 196 C288 202 292 214 288 226" fill="none" stroke="url(#ah-body)" strokeWidth="15" strokeLinecap="round" />
      {/* head */}
      <rect x="180" y="62" width="104" height="96" rx="44" fill="url(#ah-body)" stroke="#DDD6FE" />
      {/* headphones */}
      <rect x="168" y="92" width="18" height="40" rx="9" fill="url(#ah-accent)" />
      <rect x="278" y="92" width="18" height="40" rx="9" fill="url(#ah-accent)" />
      <path d="M178 96 C178 50 286 50 286 96" fill="none" stroke="#C4B5FD" strokeWidth="6" strokeLinecap="round" />
      {/* visor + face */}
      <rect x="194" y="84" width="76" height="52" rx="24" fill="url(#ah-visor)" />
      <path d="M210 112 Q218 102 226 112" fill="none" stroke="#7DD3FC" strokeWidth="5" strokeLinecap="round" />
      <path d="M238 112 Q246 102 254 112" fill="none" stroke="#7DD3FC" strokeWidth="5" strokeLinecap="round" />
      <path d="M222 122 Q232 129 242 122" fill="none" stroke="#7DD3FC" strokeWidth="3.5" strokeLinecap="round" />
      <ellipse cx="214" cy="92" rx="10" ry="4" fill="#FFFFFF" opacity="0.18" />
      {/* antenna */}
      <line x1="232" y1="62" x2="232" y2="48" stroke="#C4B5FD" strokeWidth="4" strokeLinecap="round" />
      <circle cx="232" cy="44" r="6" fill="url(#ah-accent)" />
    </g>
  </svg>
);

export default AgentHeroArt;
