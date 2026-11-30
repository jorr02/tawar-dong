import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatRupiah } from "@/lib/engine/price-parse";
import { BADGES } from "@/lib/game/badges";
import { getSellerPublic } from "@/lib/sellers/catalog";
import { readShareToken } from "@/lib/share";
import { spriteSvg } from "@/lib/sprites";

// GET /api/card?d=<signed share token>&lang=id|en → 1200×630 PNG share card.
// Used as the Open Graph image for share links and for "download card".

const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/bungee.woff")),
  readFile(join(process.cwd(), "assets/fonts/press-start-2p.woff")),
  readFile(join(process.cwd(), "assets/fonts/nunito-bold.woff")),
]);

const C = {
  navy: "#0b0820",
  panel: "rgba(11,8,32,0.88)",
  kunyit: "#ffc928",
  cyan: "#3ff0ff",
  magenta: "#ff3df2",
  text: "#f7f3ff",
  muted: "#c9c0e8",
  danger: "#ff5d5d",
  green: "#7dff6a",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const payload = readShareToken(url.searchParams.get("d"));
  const seller = payload ? getSellerPublic(payload.s) : undefined;
  if (!payload || !seller) return new Response("Invalid share link", { status: 400 });

  const lang = url.searchParams.get("lang") === "en" ? "en" : "id";
  const id = lang === "id";
  const deal = payload.o === "deal";
  const buying = seller.side === "buy";
  const unit = seller.unit?.[lang] ?? "";
  const portrait = `data:image/svg+xml;base64,${Buffer.from(spriteSvg(seller.id, deal ? "happy" : "annoyed", 256)).toString("base64")}`;
  const [bungee, pixel, nunito] = await fonts;

  const priceLine =
    deal && payload.e !== null
      ? buying
        ? { from: formatRupiah(seller.openingPrice) + unit, to: formatRupiah(payload.e) + unit, label: id ? "nilai deal" : "deal value" }
        : { from: formatRupiah(seller.openingPrice), to: formatRupiah(payload.e), label: payload.f !== payload.e ? (id ? "harga efektif" : "effective") : "" }
      : null;
  const scoreLabel = buying ? (id ? "dari nilai terbaik" : "of best value") : id ? "diskon didapat" : "discount captured";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(180deg, #2a0f4d 0%, #6a1fa0 35%, #c22a87 65%, #ff5a6e 85%, #ff9a3d 100%)",
          fontFamily: "Nunito",
          color: C.text,
          padding: 40,
        }}
      >
        <div style={{ display: "flex", width: "100%", height: "100%", background: C.panel, border: `8px solid ${C.text}`, padding: 36, gap: 40 }}>
          {/* Left: seller */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 320 }}>
            <div style={{ display: "flex", border: `8px solid ${C.navy}`, background: "#1f1850", boxShadow: "10px 10px 0 #000" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse (Satori) needs a plain <img> */}
              <img src={portrait} width={256} height={256} alt="" />
            </div>
            <div style={{ display: "flex", fontFamily: "Bungee", fontSize: 40, marginTop: 24, color: C.text }}>{seller.name}</div>
            <div style={{ display: "flex", fontSize: 22, color: C.muted, textAlign: "center" }}>{seller.location}</div>
            <div style={{ display: "flex", fontSize: 24, marginTop: 8, color: C.kunyit }}>
              {seller.item.emoji} {id ? seller.item.name : seller.item.nameEn}
            </div>
          </div>

          {/* Right: result */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", fontFamily: "Bungee", fontSize: 34, color: C.kunyit }}>TAWAR DONG!</div>
              <div style={{ display: "flex", fontFamily: "PressStart", fontSize: 16, color: C.cyan }}>
                LV {seller.level}
                {payload.u ? " · UNRANKED" : ""}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
              <div
                style={{
                  display: "flex",
                  fontFamily: "Bungee",
                  fontSize: 84,
                  lineHeight: 1,
                  color: deal ? C.kunyit : C.danger,
                  transform: "skewX(-10deg)",
                  textShadow: `5px 5px 0 ${C.navy}`,
                }}
              >
                {deal ? "DEAL SUKSES!" : "DEAL GAGAL"}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 40, paddingLeft: 10 }}>
              {payload.g && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 150,
                    height: 150,
                    flexShrink: 0,
                    border: `8px solid ${C.kunyit}`,
                    fontFamily: "Bungee",
                    fontSize: 110,
                    color: C.kunyit,
                    transform: "rotate(-8deg)",
                  }}
                >
                  {payload.g}
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
                {priceLine ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", fontFamily: "PressStart", fontSize: 20, color: C.muted, textDecoration: "line-through" }}>{priceLine.from}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ display: "flex", fontSize: 34, color: C.text }}>→</div>
                      <div style={{ display: "flex", fontFamily: "PressStart", fontSize: 30, color: C.kunyit }}>{priceLine.to}</div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", fontSize: 30, color: C.muted }}>{id ? "Nggak jadi deal kali ini 👋" : "No deal this time 👋"}</div>
                )}
                {priceLine?.label ? <div style={{ display: "flex", fontSize: 22, color: C.green }}>{priceLine.label}</div> : null}
                {payload.c !== null && (
                  <div style={{ display: "flex", fontFamily: "PressStart", fontSize: 22, color: C.cyan }}>
                    {payload.c}% {scoreLabel}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
              <div style={{ display: "flex", gap: 10, fontSize: 40 }}>
                {payload.b.slice(0, 6).map((b) => (
                  <span key={b}>{BADGES[b]?.emoji ?? ""}</span>
                ))}
              </div>
              <div style={{ display: "flex", fontSize: 22, color: C.muted }}>
                {url.host} · {id ? "Berani nawar sama AI?" : "Can you out-haggle an AI?"}
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Bungee", data: bungee, weight: 400, style: "normal" },
        { name: "PressStart", data: pixel, weight: 400, style: "normal" },
        { name: "Nunito", data: nunito, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    },
  );
}
