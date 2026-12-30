export function MineTwinLogo({ className = 'w-8 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 23L13 4L21 17L29 4L40 23"
        stroke="#E87924"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 23L21 9L30 23"
        stroke="#F6B274"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />
      <path d="M4 26H38" stroke="#E87924" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
    </svg>
  )
}

export function DataOriginBadge({
  origin,
  label,
}: {
  origin: 'real' | 'simulated'
  label?: string
}) {
  if (origin === 'real') {
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 text-[11px] font-medium tracking-wide text-emerald-300 uppercase">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
        {label ?? 'Real Industrial Data'}
      </span>
    )
  }
  return (
    <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[#E87924]/40 bg-[#E87924]/12 px-3 py-1 text-[11px] font-medium tracking-wide text-[#F7AE74] uppercase">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E87924]" />
      {label ?? 'Simulated Physics Model'}
    </span>
  )
}

export function HeroBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mtSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0E1726" />
          <stop offset="28%" stopColor="#1E2D45" />
          <stop offset="52%" stopColor="#5C4D4B" />
          <stop offset="66%" stopColor="#B86430" />
          <stop offset="74%" stopColor="#EB9E54" />
          <stop offset="100%" stopColor="#0B0F17" />
        </linearGradient>
        <radialGradient id="mtSun" cx="56%" cy="61%" r="36%">
          <stop offset="0%" stopColor="#FFF2CE" stopOpacity="0.92" />
          <stop offset="20%" stopColor="#F59B42" stopOpacity="0.56" />
          <stop offset="54%" stopColor="#B54E22" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#111827" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mtLeft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B2E33" />
          <stop offset="100%" stopColor="#121822" />
        </linearGradient>
        <linearGradient id="mtRight" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4A3936" />
          <stop offset="100%" stopColor="#111827" />
        </linearGradient>
        <linearGradient id="mtVigL" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0B0F17" stopOpacity="0.88" />
          <stop offset="46%" stopColor="#0B0F17" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#0B0F17" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id="mtVigB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0B0F17" stopOpacity="0.18" />
          <stop offset="58%" stopColor="#0B0F17" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#0B0F17" stopOpacity="1" />
        </linearGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#mtSky)" />
      <ellipse cx="890" cy="545" rx="700" ry="340" fill="url(#mtSun)" />
      <circle cx="890" cy="505" r="44" fill="#FFECC4" opacity="0.8" />

      <ellipse cx="320" cy="240" rx="300" ry="34" fill="#475569" opacity="0.22" />
      <ellipse cx="1220" cy="200" rx="340" ry="38" fill="#3B4A61" opacity="0.2" />
      <ellipse cx="840" cy="355" rx="430" ry="26" fill="#E69960" opacity="0.16" />

      <path
        d="M0,515 L140,468 L290,486 L440,445 L620,492 L780,478 L960,452 L1140,482 L1330,432 L1490,464 L1600,442 L1600,660 L0,660 Z"
        fill="#222B3B"
        opacity="0.9"
      />
      <path
        d="M0,545 L180,502 L360,520 L540,496 L710,530 L910,514 L1090,496 L1280,516 L1460,488 L1600,502 L1600,720 L0,720 Z"
        fill="#2C262E"
        opacity="0.94"
      />

      {/* Terraced open-pit copper benches */}
      <path d="M0,548 L310,568 L570,602 L720,636 L580,695 L0,760 Z" fill="url(#mtLeft)" />
      <path d="M0,578 L330,598 L595,634" stroke="#7A523F" strokeWidth="3.5" fill="none" opacity="0.52" />
      <path d="M0,612 L345,632 L540,666" stroke="#8C5D44" strokeWidth="3.5" fill="none" opacity="0.44" />
      <path d="M0,648 L320,670 L490,708" stroke="#624234" strokeWidth="4.5" fill="none" opacity="0.48" />
      <path d="M0,690 L280,715 L440,750" stroke="#4D362D" strokeWidth="5.5" fill="none" opacity="0.52" />

      <path d="M1600,536 L1220,562 L890,612 L740,646 L940,720 L1600,780 Z" fill="url(#mtRight)" />
      <path d="M1600,572 L1200,594 L870,642" stroke="#8B6046" strokeWidth="3.5" fill="none" opacity="0.44" />
      <path d="M1600,610 L1180,635 L850,680" stroke="#63483A" strokeWidth="4.5" fill="none" opacity="0.46" />

      {/* Concentrator plant silhouette */}
      <g fill="#121A27" stroke="#36465E" strokeWidth="1.2" opacity="0.96">
        <rect x="1145" y="454" width="180" height="122" />
        <rect x="1175" y="418" width="118" height="36" />
        <rect x="1040" y="472" width="70" height="104" />
        <rect x="1055" y="440" width="42" height="32" />
        <line x1="1108" y1="490" x2="1152" y2="458" stroke="#5B6E8A" strokeWidth="6" />
        <line x1="1325" y1="484" x2="1474" y2="544" stroke="#5B6E8A" strokeWidth="7" />
        <line x1="1325" y1="495" x2="1474" y2="555" stroke="#283548" strokeWidth="3" />
        <line x1="1378" y1="510" x2="1378" y2="588" stroke="#3A4B63" strokeWidth="4" />
        <line x1="1428" y1="530" x2="1428" y2="596" stroke="#3A4B63" strokeWidth="4" />
        <rect x="1348" y="538" width="96" height="44" rx="3" />
        <rect x="1480" y="474" width="38" height="100" />
        <rect x="1524" y="488" width="38" height="86" />
      </g>
      <g fill="#FBBF24" opacity="0.88">
        <circle cx="1075" cy="456" r="2.6" />
        <circle cx="1090" cy="482" r="2.4" />
        <circle cx="1196" cy="436" r="2.6" />
        <circle cx="1236" cy="436" r="2.6" />
        <circle cx="1272" cy="436" r="2.6" />
        <circle cx="1210" cy="480" r="2.8" />
        <circle cx="1264" cy="480" r="2.8" />
        <circle cx="1308" cy="508" r="2.4" />
        <circle cx="1364" cy="512" r="2.2" />
      </g>

      {/* Haul truck silhouette */}
      <g transform="translate(745,622) scale(0.95)">
        <rect x="0" y="18" width="46" height="16" rx="2" fill="#D99829" />
        <polygon points="4,-2 44,2 40,18 0,18" fill="#E3A83B" />
        <rect x="34" y="6" width="10" height="8" rx="1" fill="#1E293B" />
        <circle cx="12" cy="36" r="8" fill="#111827" stroke="#374151" strokeWidth="2" />
        <circle cx="38" cy="36" r="8" fill="#111827" stroke="#374151" strokeWidth="2" />
        <circle cx="48" cy="24" r="2.6" fill="#FEF08A" />
      </g>

      {/* Foreground stockpiles */}
      <path d="M980,750 L1145,664 L1330,765 Z" fill="#141923" />
      <path d="M1230,775 L1430,654 L1600,760 L1600,900 L1230,900 Z" fill="#0E131D" />
      <path d="M0,700 L220,722 L520,760 L900,742 L1300,755 L1600,735 L1600,900 L0,900 Z" fill="#0B0F17" />

      <rect width="1600" height="900" fill="url(#mtVigL)" />
      <rect width="1600" height="900" fill="url(#mtVigB)" />
    </svg>
  )
}
