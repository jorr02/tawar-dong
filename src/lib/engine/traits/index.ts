import type { SellerConfig, TraitHooks, TraitId } from "../types";
import { bundleTrait } from "./bundle";
import { maghribClock } from "./maghrib-clock";
import { multiIssueTrait } from "./multi-issue";
import { nonPriceTrait } from "./non-price";
import { prideTrait } from "./pride";

// Trait registry. Adding a seller with a new mechanic = write a TraitHooks object and register it.
const REGISTRY: Partial<Record<TraitId, TraitHooks>> = {
  maghrib_clock: maghribClock,
  bundle: bundleTrait,
  pride: prideTrait,
  non_price: nonPriceTrait,
  multi_issue: multiIssueTrait,
};

export function traitsFor(config: SellerConfig): TraitHooks[] {
  return config.traits.map((id) => REGISTRY[id]).filter((t): t is TraitHooks => Boolean(t));
}
