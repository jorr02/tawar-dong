import type { SellerConfig, TraitHooks, TraitId } from "../types";
import { bundleTrait } from "./bundle";
import { maghribClock } from "./maghrib-clock";
import { nonPriceTrait } from "./non-price";
import { prideTrait } from "./pride";

// Trait registry. Adding a seller with a new mechanic = write a TraitHooks object and register it.
// Phase 3 (multi_issue) plugs in here.
const REGISTRY: Partial<Record<TraitId, TraitHooks>> = {
  maghrib_clock: maghribClock,
  bundle: bundleTrait,
  pride: prideTrait,
  non_price: nonPriceTrait,
};

export function traitsFor(config: SellerConfig): TraitHooks[] {
  return config.traits.map((id) => REGISTRY[id]).filter((t): t is TraitHooks => Boolean(t));
}
