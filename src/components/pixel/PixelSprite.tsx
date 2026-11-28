// Renders a pixel-art sprite from a grid of characters. Each character maps to a colour;
// "." is transparent. Scaled up with crisp edges so it stays chunky.

export type Palette = Record<string, string>;

export function PixelSprite({
  rows,
  palette,
  size,
  title,
  className,
}: {
  rows: string[];
  palette: Palette;
  size: number;
  title?: string;
  className?: string;
}) {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const rects: React.ReactElement[] = [];
  rows.forEach((row, y) => {
    // Merge horizontal runs of the same colour into one rect.
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let run = 1;
      while (x + run < row.length && row[x + run] === c) run++;
      if (c !== "." && palette[c]) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={run} height={1} fill={palette[c]} />);
      }
      x += run;
    }
  });
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      height={(size * h) / w}
      className={`pixelated ${className ?? ""}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {rects}
    </svg>
  );
}
