import { SPRITES, spriteRows, type Expression } from "@/lib/sprites";
import { PLACES } from "@/lib/juragan/market";
import { PixelSprite } from "./PixelSprite";

/** Mode Juragan characters without a pixel sprite yet show their emoji instead. */
const EMOJI_ONLY: Record<string, string> = Object.fromEntries(PLACES.filter((p) => !p.portrait).map((p) => [p.id, p.emoji]));

export type { Expression };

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
  if (!hasPortrait(sellerId) && EMOJI_ONLY[sellerId]) {
    return (
      <span
        role="img"
        aria-label={sellerId}
        className={`flex items-center justify-center ${className ?? ""}`}
        style={{ width: size, height: size, fontSize: size * 0.7, lineHeight: 1 }}
      >
        {EMOJI_ONLY[sellerId]}
      </span>
    );
  }
  const { rows, palette, name } = spriteRows(sellerId, expression);
  return <PixelSprite rows={rows} palette={palette} size={size} title={`${name} (${expression})`} className={className} />;
}

