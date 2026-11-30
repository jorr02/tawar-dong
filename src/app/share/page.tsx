import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatRupiah } from "@/lib/engine/price-parse";
import { getSellerPublic } from "@/lib/sellers/catalog";
import { readShareToken } from "@/lib/share";

// Public landing for a shared result. Its Open Graph image is the generated share card,
// so pasting the link in WhatsApp / X / Slack shows the card as a preview.

type Props = { searchParams: Promise<{ d?: string; lang?: string }> };

async function load(props: Props) {
  const { d, lang } = await props.searchParams;
  const payload = readShareToken(d);
  const seller = payload ? getSellerPublic(payload.s) : undefined;
  const l: "id" | "en" = lang === "en" ? "en" : "id";
  return { d, payload, seller, lang: l };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { d, payload, seller, lang } = await load(props);
  if (!payload || !seller || !d) return { title: "Tawar Dong!" };
  const title =
    payload.o === "deal"
      ? `Grade ${payload.g} vs ${seller.name} — Tawar Dong!`
      : `${lang === "id" ? "Gagal deal sama" : "No deal with"} ${seller.name} — Tawar Dong!`;
  const description =
    payload.o === "deal" && payload.e !== null
      ? `${seller.item.emoji} ${formatRupiah(seller.openingPrice)}${seller.unit?.[lang] ?? ""} → ${formatRupiah(payload.e)}${seller.unit?.[lang] ?? ""}. ${lang === "id" ? "Berani nawar sama AI?" : "Can you out-haggle an AI?"}`
      : lang === "id" ? "Berani nawar sama AI?" : "Can you out-haggle an AI?";
  const image = `/api/card?d=${encodeURIComponent(d)}&lang=${lang}`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** Reads the share link at request time, so it streams in behind a Suspense boundary. */
async function SharedCard(props: Props) {
  const { d, payload, seller, lang } = await load(props);
  const id = lang === "id";
  if (!payload || !seller || !d) {
    return <p className="text-muted">{id ? "Link share-nya nggak valid." : "This share link isn't valid."}</p>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- generated PNG from our own route
    <img
      src={`/api/card?d=${encodeURIComponent(d)}&lang=${lang}`}
      alt={`${seller.name}: ${payload.o === "deal" ? `grade ${payload.g}` : "no deal"}`}
      width={1200}
      height={630}
      className="pixel-box h-auto w-full"
    />
  );
}

export default function SharePage(props: Props) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <Suspense fallback={<div className="pixel-box aspect-[1200/630] w-full animate-pulse" />}>
        <SharedCard {...props} />
      </Suspense>
      <h1 className="display-slant text-3xl text-kunyit sm:text-4xl">Tawar Dong!</h1>
      <p className="text-[var(--text)]">Berani nawar sama AI? · Can you out-haggle an AI?</p>
      <Link href="/map" className="btn-arcade bg-kunyit px-6 py-3 text-navy">
        ▶ Main sekarang · Play now
      </Link>
    </main>
  );
}
