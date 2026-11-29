import { PixelSprite, type Palette } from "./PixelSprite";

// Original 16×16 pixel portraits. Each seller = top rows + 5 face rows per expression + bottom rows.

export type Expression = "happy" | "neutral" | "annoyed";

type Sprite = { name: string; palette: Palette; top: string[]; faces: Record<Expression, string[]>; bottom: string[] };

const SPRITES: Record<string, Sprite> = {
  "bu-siti": {
    name: "Bu Siti",
    palette: {
      H: "#c2185b", h: "#8e0f42", S: "#c98b5a", s: "#a86b3f", E: "#1b1430",
      M: "#7a2333", B: "#e9787a", K: "#ffc928", k: "#9a5b00", W: "#fff4e0",
    },
    top: ["....hHHHHHHh....", "...hHHHHHHHHh...", "..hHHHHHHHHHHh..", "..HHHSSSSSSHHH..", ".hHHSSSSSSSSHHh."],
    faces: {
      neutral: [".HHSSsSSSSsSSHH.", ".HHSSEESSEESSHH.", ".HHSSSSssSSSSHH.", ".HHSSSSSSSSSSHH.", ".HHSSSMMMMSSSHH."],
      happy: [".HHSSSSSSSSSSHH.", ".HHSESSESESSEHH.", ".HHSSEESSEESSHH.", ".HHSBSSssSSBSHH.", ".HHSSMWWWWMSSHH."],
      annoyed: [".HHSESSSSSSESHH.", ".HHSSEESSEESSHH.", ".HHSSSSssSSSSHH.", ".HHSSSSMMSSSSHH.", ".HHSSMSSSSMSSHH."],
    },
    bottom: [".hHHSSSSSSSSHHh.", "..hHHHsSSsHHHh..", ".hHHHHHHHHHHHHh.", "KKKhHHHHHHHHhKKK", "KkKKKkKKKkKKKkKK", "KKKkKKKkKKKkKKKk"],
  },
  "koh-ahong": {
    name: "Koh Ahong",
    palette: {
      H: "#1b1430", S: "#e8b98a", s: "#c99466", E: "#1b1430", G: "#ffc928",
      M: "#8a3b2e", W: "#ffffff", P: "#d62828", p: "#9e1b1b",
    },
    top: ["....HHHHHHHH....", "...HHHHHHHHHH...", "..HHHHHHHHHHHH..", "..HHSSSSSSSSHH..", "..HSSSSSSSSSSH.."],
    faces: {
      neutral: [".sSSHHSSSSHHSSs.", ".sGGGGSSSSGGGGs.", ".sGEEGSSSSGEEGs.", ".sSSSSSssSSSSSs.", ".sSSSSMMMMSSSSs."],
      happy: [".sSSSSSSSSSSSSs.", ".sGGGGSSSSGGGGs.", ".sGEEGSSSSGEEGs.", ".sSSSSSssSSSSSs.", ".sSSSMWWWWMSSSs."],
      annoyed: [".sSHHSSSSSSHHSs.", ".sGGGGSSSSGGGGs.", ".sGEEGSSSSGEEGs.", ".sSSSSSssSSSSSs.", ".sSSSSMSSMSSSSs."],
    },
    bottom: ["..sSSSSSSSSSSs..", "...sSSSSSSSSs...", "......sSSs......", "..PPPPPWWPPPPP..", ".PPPPPPWWPPPPPP.", "PPpPPPPWWPPPPpPP"],
  },
  "bang-jago": {
    name: "Bang Jago",
    palette: {
      C: "#2a2a2a", c: "#111111", S: "#a86b3f", s: "#7d4e2c", H: "#241a12", E: "#0b0820",
      M: "#5a1f1f", W: "#f2e8d8", J: "#3b2f2a", j: "#6a5446", T: "#e8e8e8",
    },
    top: ["...CCCCCCCCCC...", "..CCCCCCCCCCCC..", "..cccccccccccccc", "..sSSSSSSSSSSs..", "..SSSSSSSSSSSS.."],
    faces: {
      neutral: ["..SHHSSSSSSHHS..", "..SEESSSSSSEES..", "..SSSSSssSSSSS..", "..HSSSSSSSSSSH..", "..HHSMMMMMMSHH.."],
      happy: ["..SSSSSSSSSSSS..", "..SEESSSSSSEES..", "..SSSSSssSSSSS..", "..HSSSSSSSSSSH..", "..HHMWWWWWWMHH.."],
      annoyed: ["..SSHHSSSSHHSS..", "..SEESSSSSSEES..", "..SSSSSssSSSSS..", "..HSSSSSSSSSSH..", "..HHSSMMMMSSHH.."],
    },
    bottom: ["..HHHHHHHHHHHH..", "...HHHHHHHHHH...", ".....sSSSSs.....", "..JJJJTTTTJJJJ..", ".JJjJJTTTTJJjJJ.", "JJJjJJTTTTJJjJJJ"],
  },
  "kak-rara": {
    name: "Kak Rara",
    palette: {
      H: "#5b3a29", S: "#f1c6a0", s: "#d9a57e", E: "#1b1430", B: "#ff8fab", M: "#c2185b",
      W: "#ffffff", P: "#ff9ecb", p: "#ff6fae", K: "#3ff0ff",
    },
    top: ["....HHHHHHHH....", "..HHHHHHHHHHKK..", ".HHHHHHHHHHHHKH.", ".HHHSSSSSSSSHHH.", ".HHSSSSSSSSSSHH."],
    faces: {
      neutral: [".HHSSSSSSSSSSHH.", ".HHSEESSSSEESHH.", ".HHSSSSssSSSSHH.", ".HHSBSSSSSSBSHH.", ".HHSSSMMMMSSSHH."],
      happy: [".HHSSSSSSSSSSHH.", ".HHSESSESESSEHH.", ".HHSSEESSEESSHH.", ".HHSBSSssSSBSHH.", ".HHSSMWWWWMSSHH."],
      annoyed: [".HHSESSSSSSESHH.", ".HHSEESSSSEESHH.", ".HHSSSSssSSSSHH.", ".HHSSSSSSSSSSHH.", ".HHSSSSMMSSSSHH."],
    },
    bottom: [".HHHSSSSSSSSHHH.", "HHHHHSSSSSSHHHHH", "HHHHHHSSSSHHHHHH", "HHPPPPPPPPPPPPHH", "HPPPPpPPPPpPPPPH", "PPPPPPPPPPPPPPPP"],
  },
};

export function hasPortrait(sellerId: string): boolean {
  return sellerId in SPRITES;
}

export function SellerPortrait({
  sellerId,
  expression,
  size = 64,
  className,
}: {
  sellerId: string;
  expression: Expression;
  size?: number;
  className?: string;
}) {
  const sprite = SPRITES[sellerId] ?? SPRITES["bu-siti"];
  const rows = [...sprite.top, ...sprite.faces[expression], ...sprite.bottom];
  return <PixelSprite rows={rows} palette={sprite.palette} size={size} title={`${sprite.name} (${expression})`} className={className} />;
}

/** For tests: every row must be 16 wide and every sprite 16 tall. */
export function spriteDimensions(): { id: string; ok: boolean }[] {
  return Object.entries(SPRITES).flatMap(([id, s]) =>
    (["happy", "neutral", "annoyed"] as const).map((e) => {
      const rows = [...s.top, ...s.faces[e], ...s.bottom];
      return { id: `${id}:${e}`, ok: rows.length === 16 && rows.every((r) => r.length === 16) };
    }),
  );
}
