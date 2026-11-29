import type { Metadata } from "next";
import { SellerSelect } from "@/components/SellerSelect";

export const metadata: Metadata = { title: "Peta Jakarta — Tawar Dong!" };

export default function MapPage() {
  return <SellerSelect />;
}
