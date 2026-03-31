"use client";
import Link from "next/link";
import { PRESETS, FEATURE_FLAGS } from "@/lib/constants";

// Mock data — TODO: replace with real Anchor reads
const MOCK_COINS = [
  {
    address: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    name: "USD Standard",
    symbol: "USDS",
    preset: 2,
    supply: 1_250_000,
    maxSupply: 10_000_000,
    paused: false,
    flags: new Set([0, 6, 7, 12, 19, 20]),
  },
  {
    address: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
    name: "Euro Reserve",
    symbol: "EURS",
    preset: 3,
    supply: 500_000,
    maxSupply: 5_000_000,
    paused: false,
    flags: new Set([0, 2, 6, 7, 13, 16, 21, 22]),
  },
];

function getFlagLabels(flags: Set<number>) {
  return Array.from(flags).map(bit => FEATURE_FLAGS.find(f => f.bit === bit)?.label).filter(Boolean);
}

export default function Dashboard() {
  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "48px 24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "48px" }}>
        <div>
          <p className="section-label" style={{ marginBottom: "8px" }}>// DASHBOARD</p>
          <h1 className="font-display" style={{ fontSize: "40px", fontWeight: 400, color: "var(--text)", margin: 0 }}>
            Your stablecoins.
          </h1>
        </div>
        <Link href="/deploy" className="btn-primary">Deploy New →</Link>
      </div>

      {/* Wallet not connected notice */}
      <div className="card" style={{ padding: "16px", marginBottom: "24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
          Connect wallet to see your deployed stablecoins
        </span>
        <button className="btn-outline" style={{ padding: "6px 14px", fontSize: "11px" }}>Connect Wallet →</button>
      </div>

      {/* Mock coins (shown as example) */}
      <p className="section-label" style={{ marginBottom: "16px" }}>EXAMPLE STABLECOINS (DEVNET)</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "1px", background: "var(--border)" }}>
        {MOCK_COINS.map(coin => {
          const preset = PRESETS.find(p => p.id === coin.preset);
          const supplyPct = Math.round((coin.supply / coin.maxSupply) * 100);
          const flagLabels = getFlagLabels(coin.flags);
          return (
            <Link key={coin.address} href={`/manage/${coin.address}`} style={{ textDecoration: "none" }}>
              <div style={{
                background: "var(--bg)", padding: "24px",
                transition: "background 0.1s", cursor: "pointer",
                display: "grid", gridTemplateColumns: "1fr auto",
                gap: "24px", alignItems: "center",
              }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface)")}
                onMouseLeave={e => (e.currentTarget.style.background = "var(--bg)")}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                    <h3 style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "16px", fontWeight: 600, color: "var(--text)", margin: 0 }}>{coin.name}</h3>
                    <span className="tag">{coin.symbol}</span>
                    <span className="tag" style={{ color: "var(--text-2)" }}>{preset?.name} · {preset?.label}</span>
                    {coin.paused && <span className="tag" style={{ color: "var(--red)", borderColor: "var(--red)" }}>PAUSED</span>}
                  </div>
                  <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", marginBottom: "12px" }}>
                    {coin.address.slice(0, 8)}...{coin.address.slice(-8)}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                    {flagLabels.slice(0, 6).map(l => <span key={l} className="tag">{l}</span>)}
                    {flagLabels.length > 6 && <span className="tag">+{flagLabels.length - 6} more</span>}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "24px", fontWeight: 600, color: "var(--text)", marginBottom: "4px" }}>
                    {coin.supply.toLocaleString()}
                  </p>
                  <p className="section-label" style={{ marginBottom: "8px" }}>SUPPLY / {coin.maxSupply.toLocaleString()}</p>
                  <div className="health-bar" style={{ width: "120px" }}>
                    <div className="health-bar-fill" style={{ width: `${supplyPct}%`, background: "var(--text-3)" }} />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
