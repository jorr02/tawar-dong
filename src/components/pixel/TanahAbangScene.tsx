// Low-res pixel scene: a Tanah Abang fabric stall at golden hour.
// The sun sinks with Bu Siti's clock, so the background itself is a hint.

const SKY_BANDS = ["#2a0f4d", "#46177a", "#6a1fa0", "#9a2496", "#c22a87", "#e8397c", "#ff5a6e", "#ff7a52", "#ff9a3d"];

const FABRICS = ["#3ff0ff", "#ff3df2", "#ffc928", "#7dff6a", "#ff5a6e", "#8a5cff", "#ffffff"];

export function TanahAbangScene({ clockMinutes }: { clockMinutes: number | null }) {
  // 16:30 → sun high-ish (y=10), 18:00 → sun under the horizon (y=34).
  const t = clockMinutes === null ? 0 : Math.min(1, Math.max(0, (clockMinutes - 990) / 90));
  const sunY = Math.round(10 + t * 24);
  const dusk = t * 0.55;

  return (
    <svg viewBox="0 0 96 54" preserveAspectRatio="xMidYMid slice" className="pixelated absolute inset-0 h-full w-full" aria-hidden>
      {/* Sky in hard bands */}
      {SKY_BANDS.map((c, i) => (
        <rect key={c} x={0} y={i * 4} width={96} height={4} fill={c} />
      ))}
      {/* Sun */}
      <g fill="#ffe680">
        <rect x={66} y={sunY} width={8} height={8} />
        <rect x={65} y={sunY + 1} width={10} height={6} />
        <rect x={64} y={sunY + 2} width={12} height={4} />
      </g>
      {/* Skyline */}
      <g fill="#1a1033">
        <rect x={0} y={22} width={10} height={14} />
        <rect x={10} y={18} width={7} height={18} />
        <rect x={17} y={25} width={9} height={11} />
        <rect x={27} y={15} width={6} height={21} />
        <rect x={33} y={21} width={11} height={15} />
        <rect x={45} y={24} width={8} height={12} />
        <rect x={53} y={19} width={6} height={17} />
        <rect x={76} y={23} width={10} height={13} />
        <rect x={86} y={17} width={10} height={19} />
      </g>
      {/* Lit windows */}
      <g fill="#ffc928" opacity={0.35 + dusk}>
        {[
          [2, 25], [6, 28], [12, 21], [14, 26], [29, 18], [29, 24], [36, 24], [40, 28], [47, 27], [55, 22], [79, 26], [88, 20], [92, 25], [88, 30],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
        ))}
      </g>
      {/* Ground */}
      <rect x={0} y={36} width={96} height={18} fill="#3a2142" />
      <rect x={0} y={36} width={96} height={1} fill="#5a3060" />

      {/* Stall awning stripes */}
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={i * 8} y={0} width={4} height={5} fill={i % 2 ? "#ffc928" : "#c2185b"} />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={`b${i}`} x={i * 8 + 4} y={0} width={4} height={5} fill={i % 2 ? "#c2185b" : "#ffc928"} />
      ))}
      <rect x={0} y={5} width={96} height={1} fill="#8e0f42" />
      {/* Hanging fabric bolts */}
      {Array.from({ length: 11 }, (_, i) => {
        const c = FABRICS[i % FABRICS.length];
        const h = 6 + ((i * 7) % 5);
        return (
          <g key={`f${i}`}>
            <rect x={3 + i * 8.5} y={6} width={5} height={h} fill={c} opacity={0.9} />
            <rect x={4 + i * 8.5} y={8} width={1} height={1} fill="#1a1033" opacity={0.5} />
            <rect x={6 + i * 8.5} y={10} width={1} height={1} fill="#1a1033" opacity={0.5} />
          </g>
        );
      })}
      {/* Wooden counter with folded batik */}
      <rect x={0} y={44} width={96} height={10} fill="#6b3b1f" />
      <rect x={0} y={44} width={96} height={1} fill="#a0612f" />
      {[8, 22, 60, 76].map((x, i) => (
        <g key={x}>
          <rect x={x} y={41} width={10} height={3} fill={FABRICS[(i + 2) % FABRICS.length]} />
          <rect x={x + 2} y={42} width={1} height={1} fill="#1a1033" />
          <rect x={x + 6} y={42} width={1} height={1} fill="#1a1033" />
        </g>
      ))}
      {/* Dusk tint */}
      <rect x={0} y={0} width={96} height={54} fill="#14082e" opacity={dusk} />
    </svg>
  );
}
