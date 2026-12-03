import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });
const serif = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", weight: ["300", "400"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Rails Desk · Payout agent with limits, on Celo",
  description:
    "Rails Desk pays your contractors' invoices in USD₮ on Celo, from a wallet you own, inside a weekly cap, a payee allowlist and an expiry you set. Revocable in one transaction.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#050505" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
