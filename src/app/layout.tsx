import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { SolanaWalletProvider } from "@/providers/WalletProvider";

export const metadata: Metadata = {
  title: "≡ STANDARDIZE — Solana Stablecoin Standard",
  description: "Deploy compliant stablecoins on Solana. Three presets. Every feature. No shortcuts.",
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>≡</text></svg>" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SolanaWalletProvider>
          <Nav />
          <main>{children}</main>
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
