"use client";
import { useState } from "react";
import { PRESETS, FEATURE_FLAGS } from "@/lib/constants";
import { useWallet } from "@solana/wallet-adapter-react";
import { useSSS } from "@/hooks/useSSS";

type Step = 1 | 2 | 3 | 4;

export default function DeployPage() {
  const [step, setStep] = useState<Step>(1);
  const [selectedPreset, setSelectedPreset] = useState<number | null>(null);
  const [config, setConfig] = useState({ name: "", symbol: "", decimals: "6", maxSupply: "", authority: "", complianceAuthority: "" });
  const [activeFlags, setActiveFlags] = useState<Set<number>>(new Set());
  const [deployError, setDeployError] = useState<string | null>(null);
  const [deployedMint, setDeployedMint] = useState<string | null>(null);
  const wallet = useWallet();
  const { deploy, loading: deploying } = useSSS();

  const preset = PRESETS.find(p => p.id === selectedPreset);

  const handleDeploy = async () => {
    if (!wallet.connected) { setDeployError("Connect your wallet first"); return; }
    setDeployError(null);
    try {
      const presetName = selectedPreset === 1 ? "SSS-1" : selectedPreset === 2 ? "SSS-2" : "SSS-3";
      const sdk = await deploy({
        name: config.name,
        symbol: config.symbol,
        decimals: parseInt(config.decimals),
        maxSupply: config.maxSupply ? BigInt(config.maxSupply) : 0n,
        preset: presetName as "SSS-1" | "SSS-2" | "SSS-3",
      });
      if (sdk) setDeployedMint((sdk as any).mint.toBase58());
    } catch (e: unknown) {
      setDeployError(e instanceof Error ? e.message : String(e));
    }
  };

  const toggleFlag = (bit: number) => {
    setActiveFlags(prev => {
      const n = new Set(prev);
      n.has(bit) ? n.delete(bit) : n.add(bit);
      return n;
    });
  };

  const selectPreset = (id: number) => {
    setSelectedPreset(id);
    const p = PRESETS.find(p => p.id === id);
    if (p) setActiveFlags(new Set(p.flags));
  };

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "48px 24px" }}>
      {/* Header */}
      <div style={{ marginBottom: "48px" }}>
        <p className="section-label" style={{ marginBottom: "8px" }}>// DEPLOY</p>
        <h1 className="font-display" style={{ fontSize: "40px", fontWeight: 400, color: "var(--text)", margin: 0 }}>
          Deploy a stablecoin.
        </h1>
      </div>

      {/* Steps indicator */}
      <div style={{ display: "flex", gap: "0", marginBottom: "48px", borderBottom: "1px solid var(--border)" }}>
        {[
          { n: 1, label: "Preset" },
          { n: 2, label: "Configure" },
          { n: 3, label: "Feature Flags" },
          { n: 4, label: "Review & Deploy" },
        ].map(s => (
          <button key={s.n} onClick={() => step > s.n && setStep(s.n as Step)} style={{
            flex: 1, padding: "12px 0", background: "transparent", border: "none",
            borderBottom: step === s.n ? "2px solid var(--text)" : "2px solid transparent",
            cursor: step > s.n ? "pointer" : "default",
          }}>
            <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", color: step === s.n ? "var(--text)" : "var(--text-3)" }}>
              {s.n < 10 ? `0${s.n}` : s.n} — {s.label}
            </span>
          </button>
        ))}
      </div>

      {/* Step 1: Preset */}
      {step === 1 && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1px", background: "var(--border)", marginBottom: "32px" }}>
            {PRESETS.map(p => (
              <div key={p.id} onClick={() => selectPreset(p.id)} style={{
                background: selectedPreset === p.id ? "var(--surface)" : "var(--bg)",
                padding: "32px 24px", cursor: "pointer",
                outline: selectedPreset === p.id ? `1px solid var(--text)` : "none",
                outlineOffset: "-1px",
                transition: "background 0.15s",
              }}>
                <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "36px", fontWeight: 600, color: "var(--border-2)", lineHeight: 1, marginBottom: "16px" }}>0{p.id}</p>
                <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginBottom: "8px" }}>
                  <h3 style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "16px", fontWeight: 600, color: "var(--text)", margin: 0 }}>{p.name}</h3>
                  <span className="tag">{p.label}</span>
                </div>
                <p style={{ fontSize: "12px", color: "var(--text-2)", lineHeight: 1.6 }}>{p.description}</p>
                {selectedPreset === p.id && (
                  <div style={{ marginTop: "16px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--green)", letterSpacing: "0.08em" }}>✓ SELECTED</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button className="btn-primary" disabled={!selectedPreset} onClick={() => setStep(2)} style={{ opacity: selectedPreset ? 1 : 0.3 }}>
              Continue →
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Configure */}
      {step === 2 && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "32px" }}>
            {[
              { key: "name", label: "Token Name", placeholder: "e.g. USD Stable" },
              { key: "symbol", label: "Symbol", placeholder: "e.g. USDS" },
              { key: "decimals", label: "Decimals", placeholder: "6" },
              { key: "maxSupply", label: "Max Supply (0 = unlimited)", placeholder: "1000000000" },
              { key: "authority", label: "Authority Pubkey", placeholder: "Your wallet or Squads multisig" },
              { key: "complianceAuthority", label: "Compliance Authority", placeholder: "Compliance officer pubkey" },
            ].map(f => (
              <div key={f.key}>
                <label className="section-label" style={{ display: "block", marginBottom: "6px" }}>{f.label}</label>
                <input
                  className="input"
                  value={(config as Record<string,string>)[f.key]}
                  onChange={e => setConfig(prev => ({ ...prev, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              </div>
            ))}
          </div>
          {selectedPreset === 3 && (
            <div className="card" style={{ padding: "16px", marginBottom: "24px", borderColor: "var(--amber)", display: "flex", gap: "12px" }}>
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--amber)", letterSpacing: "0.06em" }}>⚠ SSS-3 REQUIRES SQUADS V4 MULTISIG</span>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button className="btn-outline" onClick={() => setStep(1)}>← Back</button>
            <button className="btn-primary" onClick={() => setStep(3)}>Continue →</button>
          </div>
        </div>
      )}

      {/* Step 3: Feature flags */}
      {step === 3 && (
        <div>
          <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "24px" }}>
            {activeFlags.size} flags active — preset defaults pre-loaded
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px", background: "var(--border)", marginBottom: "32px" }}>
            {FEATURE_FLAGS.map(f => {
              const isActive = activeFlags.has(f.bit);
              return (
                <div key={f.bit} style={{
                  background: isActive ? "var(--surface)" : "var(--bg)",
                  padding: "16px 20px",
                  display: "flex", justifyContent: "space-between", alignItems: "flex-start",
                  gap: "16px",
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <span className="section-label">BIT {f.bit}</span>
                    </div>
                    <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", fontWeight: 600, color: isActive ? "var(--text)" : "var(--text-2)", marginBottom: "4px" }}>{f.label}</p>
                    <p style={{ fontSize: "11px", color: "var(--text-3)", lineHeight: 1.5 }}>{f.description}</p>
                  </div>
                  <div className={`toggle ${isActive ? "active" : ""}`} onClick={() => toggleFlag(f.bit)} />
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button className="btn-outline" onClick={() => setStep(2)}>← Back</button>
            <button className="btn-primary" onClick={() => setStep(4)}>Continue →</button>
          </div>
        </div>
      )}

      {/* Step 4: Review & Deploy */}
      {step === 4 && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "32px" }}>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>PRESET</p>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "24px", fontWeight: 600 }}>0{preset?.id}</span>
                <div>
                  <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "14px", fontWeight: 600 }}>{preset?.name}</p>
                  <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--text-3)", textTransform: "uppercase" }}>{preset?.label}</p>
                </div>
              </div>
            </div>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>TOKEN</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "20px", fontWeight: 600 }}>{config.name || "—"}</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", color: "var(--text-3)" }}>{config.symbol || "—"} · {config.decimals} decimals</p>
            </div>
          </div>
          <div className="card" style={{ padding: "24px", marginBottom: "24px" }}>
            <p className="section-label" style={{ marginBottom: "16px" }}>ACTIVE FEATURE FLAGS ({activeFlags.size})</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {Array.from(activeFlags).map(bit => {
                const f = FEATURE_FLAGS.find(ff => ff.bit === bit);
                return f ? <span key={bit} className="tag" style={{ color: "var(--text-2)" }}>{f.label}</span> : null;
              })}
              {activeFlags.size === 0 && <span style={{ fontSize: "12px", color: "var(--text-3)" }}>No flags active</span>}
            </div>
          </div>
          <div className="card" style={{ padding: "16px", marginBottom: "24px", borderColor: wallet.publicKey ? "var(--green)" : "#374151", display: "flex", gap: "12px", alignItems: "center" }}>
            {wallet.publicKey ? (
              <>
                <div className="pulse-dot" />
                <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--green)" }}>
                  DEVNET · {wallet.publicKey.toBase58().slice(0, 8)}...{wallet.publicKey.toBase58().slice(-6)}
                </span>
              </>
            ) : (
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)" }}>
                Network: DEVNET · Connect wallet to deploy
              </span>
            )}
          </div>
          {deployError && (
            <div className="card" style={{ padding: "12px 16px", marginBottom: "16px", borderColor: "var(--red)" }}>
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--red)" }}>{deployError}</span>
            </div>
          )}
          {deployedMint && (
            <div className="card" style={{ padding: "16px", marginBottom: "16px", borderColor: "var(--green)" }}>
              <p className="section-label" style={{ color: "var(--green)", marginBottom: "6px" }}>✓ DEPLOYED SUCCESSFULLY</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", wordBreak: "break-all" }}>{deployedMint}</p>
              <a href={`/manage/${deployedMint}`} className="btn-primary" style={{ display: "inline-flex", marginTop: "12px" }}>Manage →</a>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button className="btn-outline" onClick={() => setStep(3)}>← Back</button>
            <button className="btn-primary" onClick={handleDeploy} disabled={deploying || !wallet.publicKey} style={{ opacity: (!wallet.publicKey || deploying) ? 0.5 : 1 }}>
              {deploying ? "Deploying..." : !wallet.publicKey ? "Connect Wallet to Deploy" : "Deploy to Devnet →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
