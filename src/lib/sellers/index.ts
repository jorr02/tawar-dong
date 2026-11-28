import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { buSiti } from "./bu-siti";

// Server-only registry: these configs contain floor prices and persona prompts.
const SELLERS: Record<string, SellerConfig> = {
  [buSiti.id]: buSiti,
};

export function getSellerConfig(id: string): SellerConfig | undefined {
  return SELLERS[id];
}
