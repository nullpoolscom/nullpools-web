/**
 * An original cartoon cat with a human build, walking in place while a transaction is pending.
 * Pure SVG and CSS (see `.cat-*` in app.css), so it costs nothing to render and respects
 * prefers-reduced-motion by holding a still pose.
 */
export function WalkingCat({ size = 64, className = '' }: { size?: number; className?: string }) {
  const ink = '#050806';
  const fur = '#f1efe4';
  const furShade = '#c3cdb9';
  const coat = '#ff812c';
  const coatDark = '#d9651a';
  const coral = '#ffad62';
  const mint = '#74d887';
  return (
    <svg className={`cat ${className}`} viewBox="0 0 120 120" width={size} height={size} role="img" aria-label="A cartoon cat walking while you wait" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse className="cat-shadow" cx="60" cy="113" rx="22" ry="3" fill={ink} opacity=".28" />
      <g className="cat-ground" stroke={mint} strokeWidth="2" opacity=".35">
        <path d="M-40 116h14M-10 116h8M14 116h14M44 116h8M72 116h14M102 116h8M132 116h14M162 116h8" />
      </g>
      <g className="cat-bob">
        {/* tail */}
        <g className="cat-tail">
          <path d="M47 76C30 78 24 62 33 50" stroke={ink} strokeWidth="9" />
          <path d="M47 76C30 78 24 62 33 50" stroke={fur} strokeWidth="5.4" />
          <path d="M33 50c1.6-2.4 3.8-3.6 5-4" stroke={furShade} strokeWidth="5.4" />
        </g>
        {/* back arm and leg */}
        <g className="cat-arm cat-arm-b">
          <rect x="57" y="55" width="7" height="22" rx="3.5" fill={coatDark} stroke={ink} strokeWidth="2" />
          <circle cx="60.5" cy="79" r="4.6" fill={furShade} stroke={ink} strokeWidth="2" />
        </g>
        <g className="cat-leg cat-leg-b">
          <rect x="54" y="78" width="8" height="25" rx="4" fill={furShade} stroke={ink} strokeWidth="2" />
          <rect x="52" y="100" width="17" height="10" rx="5" fill="#142219" stroke={ink} strokeWidth="2" />
          <rect x="53" y="106" width="15" height="3" rx="1.5" fill={mint} />
        </g>
        {/* torso */}
        <rect x="44" y="46" width="32" height="36" rx="14" fill={coat} stroke={ink} strokeWidth="2" />
        <rect x="52" y="64" width="16" height="10" rx="5" fill={coatDark} opacity=".75" />
        <path d="M46 49c10 6 18 6 28 0l2 7c-11 6-21 6-32 0z" fill={coral} stroke={ink} strokeWidth="2" />
        <path d="M52 56l-2 11 7-1 1-8z" fill={coral} stroke={ink} strokeWidth="2" />
        {/* front leg and arm */}
        <g className="cat-leg cat-leg-a">
          <rect x="54" y="78" width="8" height="25" rx="4" fill={fur} stroke={ink} strokeWidth="2" />
          <rect x="52" y="100" width="17" height="10" rx="5" fill="#1c3326" stroke={ink} strokeWidth="2" />
          <rect x="53" y="106" width="15" height="3" rx="1.5" fill={mint} />
        </g>
        <g className="cat-arm cat-arm-a">
          <rect x="57" y="55" width="7" height="22" rx="3.5" fill={coat} stroke={ink} strokeWidth="2" />
          <circle cx="60.5" cy="79" r="4.6" fill={fur} stroke={ink} strokeWidth="2" />
        </g>
        {/* head */}
        <g className="cat-head">
          <path d="M45 24L47 3l14 12z" fill={fur} stroke={ink} strokeWidth="2" />
          <path d="M65 15L77 3l3 21z" fill={fur} stroke={ink} strokeWidth="2" />
          <path d="M49 19l1-9 7 6zM68 16l7-6 1 9z" fill="#ffad62" />
          <ellipse cx="62" cy="33" rx="20" ry="18" fill={fur} stroke={ink} strokeWidth="2" />
          <ellipse cx="70" cy="39" rx="10" ry="7.5" fill="#f1ecfb" />
          <g className="cat-eyes">
            <ellipse cx="67" cy="31" rx="3.2" ry="4.4" fill={ink} />
            <ellipse cx="54" cy="31" rx="3.2" ry="4.4" fill={ink} />
            <circle cx="68" cy="29.4" r="1.2" fill="#fff" />
            <circle cx="55" cy="29.4" r="1.2" fill="#fff" />
          </g>
          <path d="M73 36.5l3.6 0-1.8 2.4z" fill={coral} stroke={ink} strokeWidth="1.2" />
          <path d="M74.8 39v1.6c-1.4 1.6-3.6 1.6-5 0" stroke={ink} strokeWidth="1.4" />
          <path d="M76 38l12-3M76 40l12 2M48 38l-11-3M48 40l-11 2" stroke={ink} strokeWidth="1.1" opacity=".7" />
          <path d="M43 24c1-11 11-16 20-16s18 5 19 16c-12-5-27-5-39 0z" fill={coat} stroke={ink} strokeWidth="2" />
          <path d="M43 24c12-5 27-5 39 0l-.6 5c-12-5-26-5-37.800 0z" fill={mint} stroke={ink} strokeWidth="2" />
          <circle cx="63" cy="8" r="4.2" fill={coral} stroke={ink} strokeWidth="2" />
          <circle cx="60" cy="40" r="3.2" fill={coral} opacity=".5" />
        </g>
      </g>
    </svg>
  );
}
