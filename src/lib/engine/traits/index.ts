import type { SellerConfig, TraitHooks, TraitId } from "../types";
import { maghribClock } from "./maghrib-clock";

// Trait registry. Adding a seller with a new mechanic = write a TraitHooks object and register it.
// Phase 2/3 traits (bundle, pride, non_price, multi_issue) plug in here.
const REGISTRY: Partial<Record<TraitId, TraitHooks>> = {
  maghrib_clock: maghribClock,
};

export function traitsFor(config: SellerConfig): TraitHooks[] {
  return config.traits.map((id) => REGISTRY[id]).filter((t): t is TraitHooks => Boolean(t));
}
