// The Tawar Dong! app icon as 16×16 pixel art: a kunyit-yellow price tag on its string,
// over the sunset bands from the game's backgrounds. One source for every icon format:
// `node --experimental-strip-types scripts/generate-icons.mjs` writes favicon.ico,
// icon.svg and apple-icon.png into src/app from this data.

/** Sunset bands, top to bottom: [color, number of rows]. */
export const ICON_BANDS: [string, number][] = [
  ["#2a0f4d", 3],
  ["#6a1fa0", 3],
  ["#c22a87", 3],
  ["#ff5a6e", 3],
  ["#ff9a3d", 4],
];

export const ICON_PALETTE: Record<string, string> = {
  D: "#1a1033", // tag outline
  Y: "#ffc928", // kunyit tag
  y: "#c98a00", // "price lines" printed on the tag
  h: "#2a0f4d", // the hole
  m: "#ff3df2", // magenta string
  w: "#ffffff", // sparkles
};

// "." = background band.
export const ICON_ROWS = [
  "................",
  ".............w..",
  "................",
  "................",
  ".m..............",
  "..m..DDDDDDDDDD.",
  "...mDYYYYYYYYYD.",
  "...DmYYYYYYYYYD.",
  "..DYYhYyyyyyYYD.",
  "..DYYYYYYYYYYYD.",
  "...DYYYyyyyYYYD.",
  "....DYYYYYYYYYD.",
  ".....DDDDDDDDDD.",
  "................",
  "..w.............",
  "................",
];

/** Color of pixel (x, y) in the 16×16 grid. */
export function iconPixel(x: number, y: number): string {
  const c = ICON_ROWS[y]?.[x] ?? ".";
  if (c !== "." && ICON_PALETTE[c]) return ICON_PALETTE[c];
  let row = 0;
  for (const [color, n] of ICON_BANDS) {
    if (y < row + n) return color;
    row += n;
  }
  return ICON_BANDS[ICON_BANDS.length - 1][0];
}

/** The icon as a crisp SVG string. */
export function iconSvg(): string {
  let rects = "";
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${iconPixel(x, y)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>\n`;
}
