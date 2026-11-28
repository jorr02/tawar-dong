import { PixelSprite, type Palette } from "./PixelSprite";

// Original 16×16 pixel portrait: Bu Siti in a magenta kerudung and a kunyit-yellow batik kebaya.
// Three expressions swap the brow, eye and mouth rows.

const palette: Palette = {
  H: "#c2185b", // kerudung
  h: "#8e0f42", // kerudung shadow
  S: "#c98b5a", // skin
  s: "#a86b3f", // skin shadow
  E: "#1b1430", // eyes / brows
  M: "#7a2333", // mouth
  B: "#e9787a", // blush
  K: "#ffc928", // kebaya
  k: "#9a5b00", // batik pattern
  W: "#fff4e0", // teeth / eye shine
};

const top = [
  "....hHHHHHHh....",
  "...hHHHHHHHHh...",
  "..hHHHHHHHHHHh..",
  "..HHHSSSSSSHHH..",
  ".hHHSSSSSSSSHHh.",
];

const bottomRest = [
  ".hHHSSSSSSSSHHh.",
  "..hHHHsSSsHHHh..",
  ".hHHHHHHHHHHHHh.",
  "KKKhHHHHHHHHhKKK",
  "KkKKKkKKKkKKKkKK",
  "KKKkKKKkKKKkKKKk",
];

const faces = {
  neutral: [
    ".HHSSsSSSSsSSHH.", // brows
    ".HHSSEESSEESSHH.", // eyes
    ".HHSSSSssSSSSHH.",
    ".HHSSSSSSSSSSHH.",
    ".HHSSSMMMMSSSHH.", // mouth
  ],
  happy: [
    ".HHSSSSSSSSSSHH.",
    ".HHSESSESESSEHH.", // ^ ^ eyes
    ".HHSSEESSEESSHH.",
    ".HHSBSSssSSBSHH.", // blush
    ".HHSSMWWWWMSSHH.", // big smile
  ],
  annoyed: [
    ".HHSESSSSSSESHH.", // angled brows
    ".HHSSEESSEESSHH.",
    ".HHSSSSssSSSSHH.",
    ".HHSSSSMMSSSSHH.",
    ".HHSSMSSSSMSSHH.", // frown
  ],
};

export type Expression = keyof typeof faces;

export function BuSitiPortrait({ expression, size = 64, className }: { expression: Expression; size?: number; className?: string }) {
  const rows = [...top, ...faces[expression], ...bottomRest];
  return <PixelSprite rows={rows} palette={palette} size={size} title={`Bu Siti (${expression})`} className={className} />;
}
