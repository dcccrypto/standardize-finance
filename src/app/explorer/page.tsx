"use client";
import { useState } from "react";
import { PROGRAM_ID, FEATURE_FLAGS } from "@/lib/constants";

export default function Explorer() {
  const [query, setQuery] = useState("");

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "48px 24px" }}>
      <div style={{ marginBottom: "48px" }}>
        <p className="section-label" style={{ marginBottom: "8px" }}>// EXPLORER</p>
        <h1 className="font-display" style={{ fontSize: "40px", fontWeight: 400, color: "var(--text)", margin: 0 }}>
          Explore the standard.
        </h1>
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "48px" }}>
        <input
          className="input"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by mint address, program ID, or wallet..."
          style={{ flex: 1 }}
        />
        <button className="btn-primary">Search →</button>
      </div>

      {/* Protocol info */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px", background: "var(--border)", marginBottom: "24px" }}>
        <div style={{ background: "var(--bg)", padding: "24px", gridColumn: "1 / -1" }}>
          <p className="section-label" style={{ marginBottom: "12px" }}>PROGRAM</p>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "14px", color: "var(--text)" }}>{PROGRAM_ID}</p>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <div className="pulse-dot" />
              <span className="section-label" style={{ color: "var(--green)" }}>DEVNET LIVE</span>
              <a href={`https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`} target="_blank" rel="noopener" className="btn-outline" style={{ padding: "4px 10px", fontSize: "10px", textDecoration: "none" }}>
                View on Explorer ↗
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* All feature flags reference */}
      <p className="section-label" style={{ marginBottom: "16px" }}>FEATURE FLAG REFERENCE</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px", background: "var(--border)" }}>
        {FEATURE_FLAGS.map(f => (
          <div key={f.bit} style={{ background: "var(--bg)", padding: "16px 20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
              <span className="section-label">BIT {f.bit}</span>
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--text-3)" }}>1 &lt;&lt; {f.bit}</span>
            </div>
            <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "4px" }}>{f.label}</p>
            <p style={{ fontSize: "11px", color: "var(--text-3)", lineHeight: 1.5 }}>{f.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
