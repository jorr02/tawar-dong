// Low-res pixel backgrounds, one per seller. All original SVG, 96×54 "pixels", scaled with crisp edges.

import { TanahAbangScene } from "./TanahAbangScene";

const svgProps = {
  viewBox: "0 0 96 54",
  preserveAspectRatio: "xMidYMid slice",
  className: "pixelated absolute inset-0 h-full w-full",
  "aria-hidden": true,
} as const;

/** Neon-lit Glodok electronics counter at night. */
export function GlodokScene() {
  const boxes = ["#3ff0ff", "#ff3df2", "#ffc928", "#7dff6a", "#8a5cff", "#ff5a6e"];
  return (
    <svg {...svgProps}>
      <rect width={96} height={54} fill="#0d0a24" />
      {/* Back wall grid */}
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={`v${i}`} x={i * 8} y={0} width={1} height={40} fill="#17133a" />
      ))}
      {/* Neon signs */}
      <rect x={6} y={4} width={26} height={7} fill="#1a0f3a" />
      <rect x={7} y={5} width={24} height={1} fill="#ff3df2" />
      <rect x={7} y={9} width={24} height={1} fill="#ff3df2" />
      <rect x={9} y={7} width={3} height={1} fill="#3ff0ff" />
      <rect x={14} y={7} width={3} height={1} fill="#3ff0ff" />
      <rect x={19} y={7} width={3} height={1} fill="#3ff0ff" />
      <rect x={24} y={7} width={5} height={1} fill="#3ff0ff" />
      <rect x={62} y={3} width={28} height={9} fill="#1a0f3a" />
      <rect x={63} y={4} width={26} height={7} fill="none" stroke="#7dff6a" strokeWidth={1} />
      <rect x={66} y={7} width={20} height={1} fill="#ffc928" />
      {/* Shelves with product boxes */}
      {[16, 26].map((y) => (
        <g key={y}>
          <rect x={0} y={y + 6} width={96} height={1} fill="#3a2f6a" />
          {Array.from({ length: 15 }, (_, i) => (
            <rect key={i} x={2 + i * 6.3} y={y + (i % 3)} width={4} height={6 - (i % 3)} fill={boxes[(i + y) % boxes.length]} opacity={0.75} />
          ))}
        </g>
      ))}
      {/* Glass counter */}
      <rect x={0} y={40} width={96} height={14} fill="#1b1550" />
      <rect x={0} y={40} width={96} height={1} fill="#3ff0ff" opacity={0.8} />
      <rect x={0} y={41} width={96} height={6} fill="#3ff0ff" opacity={0.08} />
      {[10, 30, 52, 74].map((x, i) => (
        <g key={x}>
          <rect x={x} y={43} width={7} height={3} fill={boxes[i]} opacity={0.8} />
          <rect x={x + 1} y={44} width={2} height={1} fill="#0d0a24" />
        </g>
      ))}
      {/* Neon glow */}
      <rect width={96} height={54} fill="#ff3df2" opacity={0.05} />
    </svg>
  );
}

/** Dusty roadside motorbike lot under a hot orange sky. */
export function MotorLotScene() {
  return (
    <svg {...svgProps}>
      {["#ffb347", "#ff9a3d", "#ff7a52", "#e8597a", "#b64a7a"].map((c, i) => (
        <rect key={c} x={0} y={i * 5} width={96} height={5} fill={c} />
      ))}
      <rect x={0} y={25} width={96} height={4} fill="#8a4a6a" />
      {/* Overpass */}
      <rect x={0} y={12} width={96} height={3} fill="#5a2f4a" />
      {[8, 30, 52, 74].map((x) => (
        <rect key={x} x={x} y={15} width={3} height={14} fill="#5a2f4a" />
      ))}
      {/* Ground */}
      <rect x={0} y={29} width={96} height={25} fill="#c8915a" />
      <rect x={0} y={29} width={96} height={1} fill="#e0b07a" />
      {[[10, 40], [40, 36], [70, 44], [22, 50], [84, 34]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={3} height={1} fill="#a87444" />
      ))}
      {/* "DIJUAL" banner */}
      <rect x={58} y={18} width={30} height={8} fill="#f2e8d8" />
      <rect x={58} y={18} width={30} height={1} fill="#d62828" />
      <rect x={58} y={25} width={30} height={1} fill="#d62828" />
      {[61, 65, 69, 73, 77, 81].map((x) => (
        <rect key={x} x={x} y={21} width={2} height={2} fill="#d62828" />
      ))}
      {/* Scooters */}
      {[6, 34, 62].map((x, i) => (
        <g key={x}>
          <rect x={x + 2} y={36} width={14} height={4} fill={["#d62828", "#1b1430", "#3f7fd6"][i]} />
          <rect x={x + 12} y={32} width={3} height={4} fill={["#d62828", "#1b1430", "#3f7fd6"][i]} />
          <rect x={x + 11} y={31} width={5} height={1} fill="#2a2a2a" />
          <rect x={x + 4} y={35} width={6} height={1} fill="#2a2a2a" />
          <rect x={x + 1} y={40} width={4} height={4} fill="#1b1430" />
          <rect x={x + 13} y={40} width={4} height={4} fill="#1b1430" />
          <rect x={x + 2} y={41} width={2} height={2} fill="#8a8a8a" />
          <rect x={x + 14} y={41} width={2} height={2} fill="#8a8a8a" />
        </g>
      ))}
      {/* Dust haze */}
      <rect width={96} height={54} fill="#ffb347" opacity={0.08} />
    </svg>
  );
}

/** Pastel aesthetic background behind Kak Rara's DM screen. */
export function DmScene() {
  return (
    <svg {...svgProps}>
      {["#ffd6e8", "#ffc8e0", "#f7c1ef", "#e4c4ff", "#cfc8ff", "#c2d8ff"].map((c, i) => (
        <rect key={c} x={0} y={i * 9} width={96} height={9} fill={c} />
      ))}
      {[[8, 6], [80, 10], [20, 40], [70, 44], [50, 4], [88, 30], [4, 26]].map(([x, y], i) => (
        <g key={i} fill={i % 2 ? "#ffffff" : "#ff9ecb"}>
          <rect x={x} y={y + 1} width={3} height={1} />
          <rect x={x + 1} y={y} width={1} height={3} />
        </g>
      ))}
    </svg>
  );
}

/** Ci Novi's office above the Larke Textile workshop in Tanah Abang: night skyline, garment racks, a tray of gold buttons. */
export function FactoryOfficeScene() {
  const fabrics = ["#5a1b3a", "#ffc928", "#3ff0ff", "#f4f1ff", "#8a5cff", "#ff5a6e"];
  return (
    <svg {...svgProps}>
      <rect width={96} height={54} fill="#140f33" />
      {/* Big window with the night skyline */}
      <rect x={4} y={3} width={44} height={30} fill="#1f1850" />
      {[["#0b0820", 6, 18, 6, 15], ["#0b0820", 13, 12, 5, 21], ["#0b0820", 19, 20, 7, 13], ["#0b0820", 27, 9, 6, 24], ["#0b0820", 34, 16, 8, 17], ["#0b0820", 42, 22, 5, 11]].map(
        ([c, x, y, w, h], i) => (
          <rect key={i} x={x as number} y={y as number} width={w as number} height={h as number} fill={c as string} />
        ),
      )}
      {[[8, 21], [15, 15], [15, 20], [21, 23], [29, 12], [29, 17], [30, 25], [36, 19], [38, 24], [44, 25]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#ffc928" />
      ))}
      <rect x={4} y={3} width={44} height={1} fill="#3a3070" />
      <rect x={25} y={3} width={1} height={30} fill="#3a3070" />
      <rect x={4} y={18} width={44} height={1} fill="#3a3070" opacity={0.6} />
      {/* Garment rack */}
      <rect x={54} y={6} width={38} height={1} fill="#c9c0e8" />
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i}>
          <rect x={56 + i * 4} y={7} width={1} height={2} fill="#c9c0e8" />
          <rect x={55 + i * 4} y={9} width={3} height={12 + (i % 3) * 2} fill={fabrics[i % fabrics.length]} />
          <rect x={56 + i * 4} y={11} width={1} height={1} fill="#ffc928" />
          <rect x={56 + i * 4} y={14} width={1} height={1} fill="#ffc928" />
        </g>
      ))}
      {/* Fabric rolls */}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={58 + i * 10} y={28 + (i % 2)} width={8} height={4} fill={fabrics[(i + 2) % fabrics.length]} />
      ))}
      {/* Desk with a tray of gold buttons */}
      <rect x={0} y={38} width={96} height={16} fill="#2a1a2e" />
      <rect x={0} y={38} width={96} height={1} fill="#5a3a5e" />
      <rect x={30} y={40} width={22} height={6} fill="#120c1e" />
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={31 + (i % 8) * 2.6} y={41 + Math.floor(i / 8) * 2.5} width={1.6} height={1.6} fill="#ffc928" />
      ))}
      <rect x={70} y={41} width={14} height={3} fill="#f4f1ff" />
      <rect x={71} y={42} width={9} height={1} fill="#8a8a8a" />
    </svg>
  );
}

/** Fictional pixel city map of Jakarta for seller select. */
export function CityMapScene() {
  return (
    <svg viewBox="0 0 96 64" className="pixelated h-full w-full" aria-hidden>
      <rect width={96} height={64} fill="#1a1440" />
      {/* Sea */}
      <rect x={0} y={0} width={96} height={8} fill="#1f3a7a" />
      {[6, 22, 40, 58, 78].map((x) => (
        <rect key={x} x={x} y={3} width={4} height={1} fill="#3f6ad6" />
      ))}
      {/* River */}
      {Array.from({ length: 28 }, (_, i) => (
        <rect key={i} x={40 + Math.round(Math.sin(i / 3) * 4)} y={8 + i * 2} width={3} height={2} fill="#2a4f9a" />
      ))}
      {/* Roads */}
      <rect x={0} y={30} width={96} height={2} fill="#3a3070" />
      <rect x={0} y={48} width={96} height={2} fill="#3a3070" />
      <rect x={24} y={8} width={2} height={56} fill="#3a3070" />
      <rect x={70} y={8} width={2} height={56} fill="#3a3070" />
      {/* Toll road (neon) */}
      <rect x={0} y={41} width={96} height={1} fill="#ff3df2" opacity={0.6} />
      {/* City blocks */}
      {Array.from({ length: 36 }, (_, i) => {
        const x = 2 + (i % 12) * 8;
        const y = 10 + Math.floor(i / 12) * 18 + ((i * 5) % 7);
        const h = 4 + ((i * 3) % 6);
        return <rect key={i} x={x} y={y} width={5} height={h} fill={i % 5 === 0 ? "#2e2468" : "#251d55"} />;
      })}
      {/* Lit windows */}
      {Array.from({ length: 40 }, (_, i) => (
        <rect key={`w${i}`} x={(i * 17) % 94} y={10 + ((i * 11) % 50)} width={1} height={1} fill="#ffc928" opacity={0.6} />
      ))}
      {/* Monas-ish monument (generic obelisk) */}
      <rect x={47} y={22} width={2} height={8} fill="#e8e8e8" />
      <rect x={46} y={20} width={4} height={2} fill="#ffc928" />
      <rect x={44} y={30} width={8} height={2} fill="#c9c0e8" />
    </svg>
  );
}

export function SellerScene({ sellerId, clockMinutes }: { sellerId: string; clockMinutes: number | null }) {
  switch (sellerId) {
    case "koh-ahong":
      return <GlodokScene />;
    case "bang-jago":
      return <MotorLotScene />;
    case "kak-rara":
      return <DmScene />;
    case "ci-novi":
      return <FactoryOfficeScene />;
    default:
      return <TanahAbangScene clockMinutes={clockMinutes} />;
  }
}
