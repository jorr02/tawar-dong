import { describe, expect, it } from "vitest";
import { formatRupiah, parseNumberWords, parsePrice } from "@/lib/engine/price-parse";

const batik = { openingPrice: 350_000 };
const motor = { openingPrice: 12_500_000 };

describe("parsePrice", () => {
  it.each([
    ["150 aja ya bu", 150_000],
    ["150rb", 150_000],
    ["150 rb deh", 150_000],
    ["150k", 150_000],
    ["150K bisa?", 150_000],
    ["150 ribu", 150_000],
    ["Rp150.000", 150_000],
    ["rp 150.000 ya", 150_000],
    ["Rp. 150.000", 150_000],
    ["150.000", 150_000],
    ["150,000", 150_000],
    ["IDR 175000", 175_000],
    ["seratus lima puluh ribu", 150_000],
    ["dua ratus ribu aja bu", 200_000],
    ["seratus tujuh puluh lima", 175_000],
    ["dua ratus dua puluh lima ribu", 225_000],
  ])("%s → %d", (text, expected) => {
    expect(parsePrice(text, batik)).toBe(expected);
  });

  it.each([
    ["1,2jt", 1_200_000],
    ["1.2 juta", 1_200_000],
    ["10,5", 10_500_000],
    ["10 juta aja bang", 10_000_000],
    ["9.800.000", 9_800_000],
    ["sepuluh juta", 10_000_000],
    ["10,5jt", 10_500_000],
  ])("motorbike range: %s → %d", (text, expected) => {
    expect(parsePrice(text, motor)).toBe(expected);
  });

  it("returns null when there is no price", () => {
    expect(parsePrice("Ibu jualan di sini udah lama?", batik)).toBeNull();
    expect(parsePrice("halo bu", batik)).toBeNull();
  });

  it("ignores implausible numbers and clock times", () => {
    expect(parsePrice("ambil 2 ya bu", batik)).toBeNull();
    expect(parsePrice("bu udah jam 17:45 lho", batik)).toBeNull();
  });

  it("takes the last price when several are mentioned", () => {
    expect(parsePrice("dari 350 jadi 200 ya bu", batik)).toBe(200_000);
  });

  it("does not read honorifics as a unit", () => {
    expect(parsePrice("150 kak", batik)).toBe(150_000);
  });
});

describe("parseNumberWords", () => {
  it("parses compound Indonesian numbers", () => {
    expect(parseNumberWords("sebelas")?.value).toBe(11);
    expect(parseNumberWords("tiga belas ribu")?.value).toBe(13_000);
    expect(parseNumberWords("seribu")?.value).toBe(1000);
    expect(parseNumberWords("setengah juta")?.value).toBe(500_000);
  });
});

describe("formatRupiah", () => {
  it("formats with dots", () => {
    expect(formatRupiah(150000)).toBe("Rp150.000");
    expect(formatRupiah(12500000)).toBe("Rp12.500.000");
  });
});
