import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { bangJago } from "./bang-jago";
import { buSiti } from "./bu-siti";
import { kakRara } from "./kak-rara";
import { kohAhong } from "./koh-ahong";

// Server-only registry: these configs contain floor prices and persona prompts.
const SELLERS: Record<string, SellerConfig> = {
  [buSiti.id]: buSiti,
  [kohAhong.id]: kohAhong,
  [bangJago.id]: bangJago,
  [kakRara.id]: kakRara,
};

export const ALL_SELLER_CONFIGS = Object.values(SELLERS);

export function getSellerConfig(id: string): SellerConfig | undefined {
  return SELLERS[id];
}
