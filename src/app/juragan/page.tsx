import type { Metadata } from "next";
import { JuraganHome } from "@/components/juragan/JuraganHome";

export const metadata: Metadata = { title: "Mode Juragan — Tawar Dong!" };

export default function JuraganPage() {
  return <JuraganHome />;
}
