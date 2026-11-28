import { notFound } from "next/navigation";
import { Game } from "@/components/game/Game";
import { getSellerPublic, SELLERS_PUBLIC } from "@/lib/sellers/catalog";

export function generateStaticParams() {
  return SELLERS_PUBLIC.filter((s) => s.available).map((s) => ({ sellerId: s.id }));
}

export default async function PlayPage({ params }: { params: Promise<{ sellerId: string }> }) {
  const { sellerId } = await params;
  const seller = getSellerPublic(sellerId);
  if (!seller || !seller.available) notFound();
  return <Game seller={seller} />;
}
