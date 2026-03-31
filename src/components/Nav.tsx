"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useState } from "react";

export function Nav() {
  const path = usePathname();
  const { publicKey, connected, disconnect, select, wallets } = useWallet();
  const [showWallets, setShowWallets] = useState(false);

  const truncate = (pk: string) => `${pk.slice(0, 4)}...${pk.slice(-4)}`;

  return (
    <nav style={{
      position: "sticky", top: 0, zIndex: 50,
      background: "rgba(13,13,13,0.92)",
      backdropFilter: "blur(8px)",
      borderBottom: "1px solid var(--border)",
      padding: "0 24px",
      height: "52px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    }}>
      <Link href="/" style={{ textDecoration: "none" }}>
        <span style={{
          fontFamily: "JetBrains Mono, monospace",
          fontSize: "13px",
          fontWeight: 600,
          letterSpacing: "0.12em",
          color: "var(--text)",
          textTransform: "uppercase",
        }}>
          ≡ STANDARDIZE
        </span>
      </Link>

      <div style={{ display: "flex", gap: "32px", alignItems: "center" }}>
        {[
          { href: "/deploy", label: "Deploy" },
          { href: "/dashboard", label: "Manage" },
          { href: "/explorer", label: "Explorer" },
        ].map(({ href, label }) => (
          <Link key={href} href={href} style={{
            fontFamily: "JetBrains Mono, monospace",
            fontSize: "11px",
            fontWeight: 500,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            textDecoration: "none",
            color: path === href ? "var(--text)" : "var(--text-3)",
            transition: "color 0.15s",
          }}>
            {label}
          </Link>
        ))}
      </div>

      {/* Wallet */}
      <div style={{ position: "relative" }}>
        {connected && publicKey ? (
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <div className="pulse-dot" />
            <button
              className="btn-outline"
              style={{ padding: "6px 14px", fontSize: "11px" }}
              onClick={() => disconnect()}
            >
              {truncate(publicKey.toBase58())} ×
            </button>
          </div>
        ) : (
          <div style={{ position: "relative" }}>
            <button
              className="btn-outline"
              style={{ padding: "6px 14px", fontSize: "11px" }}
              onClick={() => setShowWallets(!showWallets)}
            >
              Connect Wallet →
            </button>
            {showWallets && (
              <div style={{
                position: "absolute", right: 0, top: "calc(100% + 8px)",
                background: "var(--surface)", border: "1px solid var(--border)",
                borderRadius: "4px", minWidth: "160px", zIndex: 100,
              }}>
                {wallets.length === 0 && (
                  <div style={{ padding: "12px 16px", fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)" }}>
                    No wallets found
                  </div>
                )}
                {wallets.map(w => (
                  <button key={w.adapter.name} onClick={() => { select(w.adapter.name); setShowWallets(false); }}
                    style={{
                      display: "block", width: "100%", padding: "12px 16px",
                      background: "transparent", border: "none", cursor: "pointer",
                      fontFamily: "JetBrains Mono, monospace", fontSize: "11px",
                      color: "var(--text-2)", textAlign: "left",
                      letterSpacing: "0.06em", textTransform: "uppercase",
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                  >
                    {w.adapter.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
