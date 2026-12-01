import type { Metadata, Viewport } from "next";
import { Bungee, Nunito, Press_Start_2P } from "next/font/google";
import { AccountProvider } from "@/components/AccountProvider";
import { CheatCodes } from "@/components/CheatCodes";
import { PrefsProvider } from "@/components/PrefsProvider";
import "./globals.css";

const bungee = Bungee({ variable: "--font-bungee", weight: "400", subsets: ["latin"] });
const pressStart = Press_Start_2P({ variable: "--font-press-start", weight: "400", subsets: ["latin"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Tawar Dong! — AI haggling game",
  description: "Bargain with AI sellers in a retro Jakarta. The LLM handles personality, the code handles the money.",
};

export const viewport: Viewport = {
  themeColor: "#2a0f4d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${bungee.variable} ${pressStart.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <PrefsProvider>
          <AccountProvider>
            <div className="flex-1 flex flex-col">{children}</div>
            <CheatCodes />
          </AccountProvider>
          <footer className="px-4 py-3 text-center text-xs text-muted bg-navy/80">
            Sellers are AI characters. Prices are fictional. · Penjualnya karakter AI, harganya fiktif.
          </footer>
        </PrefsProvider>
      </body>
    </html>
  );
}
