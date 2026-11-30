import { describe, expect, it } from "vitest";
import { parseTermsFromText } from "@/lib/engine/terms-parse";
import { getSellerPublic } from "@/lib/sellers/catalog";

const issues = getSellerPublic("ci-novi")!.issues!;
const read = (msg: string) => Object.fromEntries(parseTermsFromText(msg, issues).map((t) => [t.issueId, t.optionId]));

// Messages from a real playtest where Ci Novi mixed up payment terms and delivery time.
describe("reading payment and delivery terms from chat", () => {
  it("termin (payment) is never read as delivery", () => {
    expect(read("bagaimana kalau termin saya naikkan jadi 3 minggu tapi tetap 6.450 yah ci")).toEqual({ payment: "cash" });
  });

  it("splits payment and delivery in one sentence", () => {
    expect(read("termin bayar saya naikkan batas 3 minggu pengiriman 3 minggu gimana, harga stay 6.450 yah ci")).toEqual({
      payment: "cash",
      delivery: "w4",
    });
    expect(
      read(
        "saya bisa percepat untuk pengiriman jadi 2 minggu ci, termin bayar jadi 1 bulan, jadi cici sudah terjual baju dulu, 2 minggu kemudian bayar saya gimana, harga 6.400 yah ci",
      ),
    ).toEqual({ payment: "net30", delivery: "w2" });
  });

  it("reads a keyword that comes after the duration", () => {
    expect(
      read("untuk waktu tentu saya bisa penuhin 4 minggu langsung ready, termin pembayaran saya kasi 1 minggu boleh deh ci, tapi harga saya turunin mentok 6.450 yah ci"),
    ).toEqual({ delivery: "w4", payment: "cash" });
  });

  it("maps to the options that exist", () => {
    expect(read("saya naik kan termin bayar jadi 2 bulan")).toEqual({ payment: "net60" });
    expect(read("gimana kalau 6.100, pengiriman jadi 1 minggu aja, langsung sampai di gudang cici dalam 1 minggu")).toEqual({ delivery: "w2" });
    expect(read("tempo 30 hari ya ci")).toEqual({ payment: "net30" });
    expect(read("net 60, kirim sebulan")).toEqual({ payment: "net60", delivery: "w4" });
    expect(read("bayarnya cash aja, kirim dua minggu")).toEqual({ payment: "cash", delivery: "w2" });
  });

  it("ignores 'cash flow' and sentences without terms", () => {
    expect(read("jadi cash flow cici udah benar benar aman, harga 6.350 saya mentok yah")).toEqual({});
    expect(read("brand sebelah kalau pesan cuma 5000 pcs saya kasi harga Rp7.000")).toEqual({});
    expect(read("halo ci, apa kabar?")).toEqual({});
  });
});
