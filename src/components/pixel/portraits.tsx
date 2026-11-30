import { SPRITES, spriteRows, type Expression } from "@/lib/sprites";
import { PixelSprite } from "./PixelSprite";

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
  const { rows, palette, name } = spriteRows(sellerId, expression);
  return <PixelSprite rows={rows} palette={palette} size={size} title={`${name} (${expression})`} className={className} />;
}

