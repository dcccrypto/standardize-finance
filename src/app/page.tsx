import Link from "next/link";
import { PRESETS, FEATURE_FLAGS, PROGRAM_ID } from "@/lib/constants";

const STAT_ITEMS = [
  { value: "332", label: "Pull Requests Merged" },
  { value: "50", label: "Features Shipped" },
  { value: "3", label: "Audit Sprints" },
  { value: "25", label: "Feature Flags" },
];

const FEATURE_STRIP = [
  "Transfer Hooks", "PBS", "APC", "CDP", "Compliance", "Multisig",
  "Travel Rule", "Sanctions Oracle", "ZK Credentials", "Reserve Attestation",
  "Insurance Vault", "Redemption Queue",
];

export default function Home() {
  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>

      {/* Hero */}
      <section style={{ paddingTop: "80px", paddingBottom: "64px", display: "grid", gridTemplateColumns: "1fr 400px", gap: "48px", alignItems: "center" }}>
        {/* Left */}
        <div>
          <p className="section-label" style={{ marginBottom: "24px" }}>// SOLANA STABLECOIN STANDARD</p>
          <h1 style={{ margin: "0 0 8px", lineHeight: 1.05 }}>
            <span className="font-display" style={{ fontSize: "clamp(48px, 7vw, 88px)", fontWeight: 400, color: "var(--text-2)", display: "block" }}>
              Set the
            </span>
            <span className="font-display" style={{ fontSize: "clamp(48px, 7vw, 88px)", fontWeight: 400, color: "var(--text)", display: "block" }}>
              standard.
            </span>
          </h1>
          <p style={{
            fontFamily: "JetBrains Mono, monospace",
            fontSize: "11px",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: "var(--text-3)",
            margin: "24px 0 36px",
            lineHeight: 1.8,
            maxWidth: "480px",
          }}>
            Deploy compliant Solana stablecoins in minutes.<br />
            Three presets. Every feature. No shortcuts.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <Link href="/deploy" className="btn-primary">Launch App →</Link>
            <a href="https://github.com/dcccrypto/solana-stablecoin-standard" target="_blank" rel="noopener" className="btn-outline">View on GitHub</a>
          </div>
        </div>

        {/* Right: Status card */}
        <div className="card" style={{ padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "20px" }}>
            <div className="pulse-dot" />
            <span className="section-label" style={{ color: "var(--green)" }}>DEVNET LIVE</span>
          </div>
          <div style={{ marginBottom: "16px" }}>
            <p className="section-label" style={{ marginBottom: "4px" }}>PROGRAM ID</p>
            <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", wordBreak: "break-all" }}>
              {PROGRAM_ID}
            </p>
          </div>
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: "16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            {[
              { label: "COMMITS", value: "332" },
              { label: "BUGS FIXED", value: "37" },
              { label: "FEATURES", value: "50" },
              { label: "AUDIT PASSES", value: "3" },
            ].map(s => (
              <div key={s.label}>
                <p className="section-label" style={{ marginBottom: "2px" }}>{s.label}</p>
                <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "20px", fontWeight: 600, color: "var(--text)" }}>{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature strip ticker */}
      <div style={{ borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)", padding: "12px 0", overflow: "hidden", marginBottom: "64px" }}>
        <div className="ticker-inner" style={{ display: "inline-flex", gap: "32px" }}>
          {[...FEATURE_STRIP, ...FEATURE_STRIP].map((f, i) => (
            <span key={i} style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--text-3)", whiteSpace: "nowrap" }}>
              {f}
            </span>
          ))}
        </div>
      </div>

      {/* Stats */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "1px", background: "var(--border)", marginBottom: "80px" }}>
        {STAT_ITEMS.map(s => (
          <div key={s.label} style={{ background: "var(--bg)", padding: "32px 24px" }}>
            <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "40px", fontWeight: 600, color: "var(--text)", lineHeight: 1, marginBottom: "8px" }}>{s.value}</p>
            <p className="section-label">{s.label}</p>
          </div>
        ))}
      </section>

      {/* Presets */}
      <section style={{ marginBottom: "80px" }}>
        <div style={{ marginBottom: "40px" }}>
          <p className="section-label" style={{ marginBottom: "8px" }}>// PRESETS</p>
          <h2 className="font-display" style={{ fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 400, color: "var(--text)", margin: 0 }}>
            Pick your standard.
          </h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1px", background: "var(--border)" }}>
          {PRESETS.map((p, i) => (
            <div key={p.id} style={{ background: "var(--bg)", padding: "40px 32px", position: "relative" }}>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "48px", fontWeight: 600, color: "var(--border-2)", lineHeight: 1, marginBottom: "16px" }}>0{p.id}</p>
              <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "8px" }}>
                <h3 style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "18px", fontWeight: 600, color: "var(--text)", margin: 0 }}>{p.name}</h3>
                <span className="tag">{p.label}</span>
              </div>
              <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: 1.6, marginBottom: "24px" }}>{p.description}</p>
              <div style={{ marginBottom: "32px" }}>
                {p.features.map(f => (
                  <div key={f} style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                    <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--text-3)" }}>—</span>
                    <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{f}</span>
                  </div>
                ))}
              </div>
              <Link href={`/deploy?preset=${p.id}`} className="btn-primary" style={{ width: "100%", justifyContent: "center" }}>
                Deploy {p.name} →
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Feature flags preview */}
      <section style={{ marginBottom: "80px" }}>
        <div style={{ marginBottom: "40px" }}>
          <p className="section-label" style={{ marginBottom: "8px" }}>// FEATURE FLAGS</p>
          <h2 className="font-display" style={{ fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 400, color: "var(--text)", margin: 0 }}>
            25 flags. One u64.
          </h2>
          <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", letterSpacing: "0.08em", textTransform: "uppercase", marginTop: "8px" }}>
            Zero overhead for bits you don't set.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "1px", background: "var(--border)" }}>
          {FEATURE_FLAGS.slice(0, 8).map(f => (
            <div key={f.bit} style={{ background: "var(--bg)", padding: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                <span className="section-label">BIT {f.bit}</span>
              </div>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>{f.label}</p>
              <p style={{ fontSize: "11px", color: "var(--text-3)", lineHeight: 1.5 }}>{f.description}</p>
            </div>
          ))}
        </div>
        <div style={{ textAlign: "center", marginTop: "24px" }}>
          <Link href="/deploy" className="btn-outline">Explore all 25 flags →</Link>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ borderTop: "1px solid var(--border)", padding: "32px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text-3)" }}>
          ≡ STANDARDIZE.FINANCE
        </span>
        <div style={{ display: "flex", gap: "24px" }}>
          <a href="https://github.com/dcccrypto/solana-stablecoin-standard" target="_blank" rel="noopener" style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text-3)", textDecoration: "none" }}>GitHub</a>
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text-3)" }}>Apache 2.0</span>
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text-3)" }}>Devnet</span>
        </div>
      </footer>
    </div>
  );
}
