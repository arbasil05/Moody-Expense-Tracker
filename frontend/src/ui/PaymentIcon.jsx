export function PaymentIcon({ match }) {
  if (match.path) {
    return (
      <svg viewBox="0 0 24 24" fill={match.hex} aria-hidden="true">
        <path d={match.path} />
      </svg>
    );
  }
  const symbols = {
    // Lucide v0.468.0 (ISC)
    signal: <path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16" />,
    wifi: <path d="M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.859a10 10 0 0 1 14 0M8.5 16.429a5 5 0 0 1 7 0" />,
    smartphone: (
      <>
        <rect width="14" height="20" x="5" y="2" rx="2" />
        <path d="M12 18h.01" />
      </>
    ),
    utensils: (
      <>
        <path d="M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 7v14" />
        <path d="M16 3v18M16 3c-2 2-3 5-3 8h3" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="2" />
        <path d="M3 9h18M16 14h2" />
        <path d="M6 6V4a1 1 0 0 1 1-1h11" />
      </>
    ),
    car: (
      <>
        <path d="m5 11 1.5-5h11l1.5 5" />
        <path d="M4 11h16l1 3v5h-3v-2H6v2H3v-5l1-3Z" />
        <path d="M6 14h2M16 14h2" />
      </>
    ),
    'shopping-bag': (
      <>
        <path d="M4 8h16l-1 13H5L4 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </>
    ),
    stethoscope: (
      <>
        <path d="M6 3v5a4 4 0 0 0 8 0V3" />
        <path d="M6 3H4v2h2M14 3h2v2h-2M10 12v2a4 4 0 0 0 8 0v-1" />
        <circle cx="18" cy="11" r="2" />
      </>
    ),
    receipt: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
    'briefcase': (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" />
      </>
    ),
    'credit-card': (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h3" />
      </>
    ),
    film: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4" />
      </>
    ),
    'heart-pulse': (
      <>
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
        <path d="M3 12h4l2-3 3 6 2-3h7" />
      </>
    ),
    'graduation-cap': (
      <>
        <path d="m2 10 10-5 10 5-10 5-10-5Z" />
        <path d="M6 12v5c3.5 2.5 8.5 2.5 12 0v-5M22 10v6" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
      </>
    ),
    sparkles: (
      <>
        <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5ZM5 3l.8 2.2L8 6l-2.2.8L5 9l-.8-2.2L2 6l2.2-.8L5 3Z" />
      </>
    ),
    'circle-ellipsis': (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="8" cy="12" r=".7" fill="currentColor" />
        <circle cx="12" cy="12" r=".7" fill="currentColor" />
        <circle cx="16" cy="12" r=".7" fill="currentColor" />
      </>
    ),
    laptop: (
      <>
        <rect x="4" y="4" width="16" height="12" rx="1.5" />
        <path d="M2 20h20l-2-4H4l-2 4Z" />
      </>
    ),
    'building-2': (
      <>
        <path d="M3 21h18M5 21V5l7-3v19M19 21V9l-7-4M8 8v.1M8 12v.1M8 16v.1M15 12v.1M15 16v.1" />
      </>
    ),
    'trending-up': (
      <>
        <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />
      </>
    ),
    gift: (
      <>
        <path d="M20 12v10H4V12M2 7h20v5H2zM12 7v15" />
        <path d="M12 7H7.5a2.5 2.5 0 1 1 2.5-2.5V7ZM12 7h4.5a2.5 2.5 0 1 0-2.5-2.5V7Z" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#0b1220" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {symbols[match.icon]}
    </svg>
  );
}
