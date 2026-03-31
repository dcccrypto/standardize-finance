"use client";
import { useState, useEffect } from "react";
import { FEATURE_FLAGS } from "@/lib/constants";
import { useManagedCoin } from "@/hooks/useManagedCoin";
import { useWallet } from "@solana/wallet-adapter-react";

type Tab = "overview" | "mint" | "compliance" | "flags" | "cdp" | "pbs" | "apc" | "travel" | "reserve" | "settings";

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "mint", label: "Mint / Burn" },
  { id: "compliance", label: "Compliance" },
  { id: "flags", label: "Feature Flags" },
  { id: "cdp", label: "CDP" },
  { id: "pbs", label: "PBS" },
  { id: "apc", label: "APC" },
  { id: "travel", label: "Travel Rule" },
  { id: "reserve", label: "Reserves" },
  { id: "settings", label: "Settings" },
];

function TxResult({ txHash, error }: { txHash: string | null; error: string | null }) {
  if (!txHash && !error) return null;
  if (error) return (
    <div className="card" style={{ padding: "10px 14px", margin: "12px 0", borderColor: "var(--red)" }}>
      <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--red)" }}>⚠ {error}</span>
    </div>
  );
  return (
    <div className="card" style={{ padding: "10px 14px", margin: "12px 0", borderColor: "var(--green)" }}>
      <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--green)" }}>✓ TX: </span>
      <a href={`https://explorer.solana.com/tx/${txHash!}?cluster=devnet`} target="_blank" rel="noopener"
        style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", wordBreak: "break-all" }}>
        {txHash!.slice(0, 20)}...{txHash!.slice(-10)}
      </a>
    </div>
  );
}

export default function ManagePage({ params }: { params: { address: string } }) {
  const [tab, setTab] = useState<Tab>("overview");
  const wallet = useWallet();

  const {
    featureFlags, blacklist, loading, txHash, error, connected,
    loadFeatureFlags, loadBlacklist,
    blacklistAdd, blacklistRemove, freezeAccount, thawAccount,
    setFlag, clearFlag,
    commitProbabilistic, openChannel, submitWorkProof, forceCloseChannel,
  } = useManagedCoin(params.address);

  useEffect(() => {
    if (connected) {
      loadFeatureFlags();
      loadBlacklist();
    }
  }, [connected]);

  // Form states
  const [blacklistAddr, setBlacklistAddr] = useState("");
  const [freezeAddr, setFreezeAddr] = useState("");
  const [pbsHash, setPbsHash] = useState("");
  const [pbsAmount, setPbsAmount] = useState("");
  const [pbsClaimant, setPbsClaimant] = useState("");
  const [pbsExpiry, setPbsExpiry] = useState("");
  const [pbsEscrow, setPbsEscrow] = useState("");
  const [apcCounterparty, setApcCounterparty] = useState("");
  const [apcDeposit, setApcDeposit] = useState("");
  const [apcTimeout, setApcTimeout] = useState("100000");
  const [apcChannelId, setApcChannelId] = useState("");
  const [apcProofHash, setApcProofHash] = useState("");

  const isFlagActive = (bit: number) => featureFlags !== null && (featureFlags & (1n << BigInt(bit))) !== 0n;

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "48px 24px" }}>
      {/* Header */}
      <div style={{ marginBottom: "32px" }}>
        <p className="section-label" style={{ marginBottom: "8px" }}>// MANAGE</p>
        <div style={{ display: "flex", alignItems: "baseline", gap: "16px" }}>
          <h1 className="font-display" style={{ fontSize: "32px", fontWeight: 400, color: "var(--text)", margin: 0 }}>
            {params.address.slice(0, 8)}...{params.address.slice(-8)}
          </h1>
        </div>
        <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", marginTop: "8px" }}>
          {params.address}
        </p>
        {!connected && (
          <div style={{ marginTop: "12px", padding: "10px 14px", background: "var(--surface)", border: "1px solid var(--border-2)", borderRadius: "2px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)" }}>Connect wallet to execute transactions</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: "32px", overflowX: "auto" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            padding: "10px 16px", background: "transparent", border: "none",
            borderBottom: tab === t.id ? "2px solid var(--text)" : "2px solid transparent",
            cursor: "pointer", whiteSpace: "nowrap",
          }}>
            <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", letterSpacing: "0.08em", textTransform: "uppercase", color: tab === t.id ? "var(--text)" : "var(--text-3)" }}>
              {t.label}
            </span>
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === "overview" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1px", background: "var(--border)", marginBottom: "24px" }}>
            <div style={{ background: "var(--bg)", padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "6px" }}>MINT ADDRESS</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", wordBreak: "break-all" }}>{params.address}</p>
            </div>
            <div style={{ background: "var(--bg)", padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "6px" }}>ACTIVE FLAGS</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "28px", fontWeight: 600, color: "var(--text)" }}>
                {featureFlags !== null ? FEATURE_FLAGS.filter(f => isFlagActive(f.bit)).length : "—"}
              </p>
            </div>
            <div style={{ background: "var(--bg)", padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "6px" }}>BLACKLISTED</p>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "28px", fontWeight: 600, color: "var(--text)" }}>{blacklist.length}</p>
            </div>
          </div>
          <p className="section-label" style={{ marginBottom: "12px" }}>ACTIVE FEATURE FLAGS</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {featureFlags !== null
              ? FEATURE_FLAGS.filter(f => isFlagActive(f.bit)).map(f => (
                  <span key={f.bit} className="tag" style={{ color: "var(--text-2)" }}>{f.label}</span>
                ))
              : <span style={{ fontSize: "12px", color: "var(--text-3)" }}>Connect wallet to load</span>
            }
          </div>
        </div>
      )}

      {/* Compliance */}
      {tab === "compliance" && (
        <div>
          <TxResult txHash={txHash} error={error} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "24px" }}>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>BLACKLIST</p>
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>WALLET ADDRESS</label>
              <input className="input" value={blacklistAddr} onChange={e => setBlacklistAddr(e.target.value)} placeholder="Wallet pubkey" style={{ marginBottom: "10px" }} />
              <div style={{ display: "flex", gap: "8px" }}>
                <button className="btn-outline" onClick={() => blacklistAdd(blacklistAddr)} disabled={loading || !blacklistAddr}
                  style={{ flex: 1, justifyContent: "center", borderColor: "var(--red)", color: "var(--red)", opacity: loading ? 0.5 : 1 }}>
                  {loading ? "..." : "Blacklist"}
                </button>
                <button className="btn-outline" onClick={() => blacklistRemove(blacklistAddr)} disabled={loading || !blacklistAddr}
                  style={{ flex: 1, justifyContent: "center", opacity: loading ? 0.5 : 1 }}>
                  Remove
                </button>
              </div>
            </div>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>FREEZE / THAW</p>
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>TOKEN ACCOUNT</label>
              <input className="input" value={freezeAddr} onChange={e => setFreezeAddr(e.target.value)} placeholder="Token account pubkey" style={{ marginBottom: "10px" }} />
              <div style={{ display: "flex", gap: "8px" }}>
                <button className="btn-outline" onClick={() => freezeAccount(freezeAddr)} disabled={loading || !freezeAddr}
                  style={{ flex: 1, justifyContent: "center", borderColor: "var(--red)", color: "var(--red)", opacity: loading ? 0.5 : 1 }}>
                  Freeze
                </button>
                <button className="btn-outline" onClick={() => thawAccount(freezeAddr)} disabled={loading || !freezeAddr}
                  style={{ flex: 1, justifyContent: "center", opacity: loading ? 0.5 : 1 }}>
                  Thaw
                </button>
              </div>
            </div>
          </div>
          {blacklist.length > 0 && (
            <div>
              <p className="section-label" style={{ marginBottom: "12px" }}>CURRENT BLACKLIST ({blacklist.length})</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "1px", background: "var(--border)" }}>
                {blacklist.map(pk => (
                  <div key={pk.toBase58()} style={{ background: "var(--bg)", padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)" }}>{pk.toBase58()}</span>
                    <button className="btn-outline" style={{ padding: "4px 10px", fontSize: "10px" }} onClick={() => blacklistRemove(pk.toBase58())}>Remove</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Feature Flags */}
      {tab === "flags" && (
        <div>
          <TxResult txHash={txHash} error={error} />
          <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "24px" }}>
            {featureFlags !== null ? `${FEATURE_FLAGS.filter(f => isFlagActive(f.bit)).length} / ${FEATURE_FLAGS.length} flags active` : "Connect wallet to load flags"}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px", background: "var(--border)" }}>
            {FEATURE_FLAGS.map(f => {
              const isActive = isFlagActive(f.bit);
              return (
                <div key={f.bit} style={{
                  background: isActive ? "var(--surface)" : "var(--bg)",
                  padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px",
                }}>
                  <div style={{ flex: 1 }}>
                    <span className="section-label">BIT {f.bit}</span>
                    <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", fontWeight: 600, color: isActive ? "var(--text)" : "var(--text-2)", margin: "4px 0" }}>{f.label}</p>
                    <p style={{ fontSize: "11px", color: "var(--text-3)", lineHeight: 1.5 }}>{f.description}</p>
                  </div>
                  <button
                    className={`toggle ${isActive ? "active" : ""}`}
                    disabled={loading || !connected}
                    onClick={() => isActive ? clearFlag(1n << BigInt(f.bit)) : setFlag(1n << BigInt(f.bit))}
                    style={{ opacity: !connected ? 0.4 : 1, cursor: connected ? "pointer" : "not-allowed" }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CDP */}
      {tab === "cdp" && (
        <div>
          <TxResult txHash={txHash} error={error} />
          <div className="card" style={{ padding: "16px", marginBottom: "24px" }}>
            <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)" }}>
              CDP operations require collateral vault PDAs. Provide collateral mint, user token accounts, and vault token accounts below.
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>DEPOSIT COLLATERAL</p>
              <input className="input" placeholder="Collateral mint pubkey" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Your collateral token account" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Vault token account" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Amount (native units)" style={{ marginBottom: "16px" }} />
              <button className="btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Deposit →</button>
            </div>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>BORROW STABLE</p>
              <input className="input" placeholder="Collateral mint pubkey" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Your SSS token account" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Pyth price feed account" style={{ marginBottom: "10px" }} />
              <input className="input" placeholder="Amount to borrow" style={{ marginBottom: "16px" }} />
              <button className="btn-outline" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Borrow</button>
            </div>
          </div>
        </div>
      )}

      {/* PBS */}
      {tab === "pbs" && (
        <div>
          <TxResult txHash={txHash} error={error} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "32px" }}>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>CREATE COMMITMENT</p>
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>CONDITION HASH (32 bytes hex)</label>
              <input className="input" value={pbsHash} onChange={e => setPbsHash(e.target.value)} placeholder="sha256 hex (64 chars)" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>AMOUNT (token units)</label>
              <input className="input" value={pbsAmount} onChange={e => setPbsAmount(e.target.value)} placeholder="1000000" type="number" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>CLAIMANT PUBKEY</label>
              <input className="input" value={pbsClaimant} onChange={e => setPbsClaimant(e.target.value)} placeholder="Claimant address" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>EXPIRY SLOT</label>
              <input className="input" value={pbsExpiry} onChange={e => setPbsExpiry(e.target.value)} placeholder="e.g. 452000000" type="number" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>ESCROW TOKEN ACCOUNT</label>
              <input className="input" value={pbsEscrow} onChange={e => setPbsEscrow(e.target.value)} placeholder="Pre-created escrow ATA" style={{ marginBottom: "16px" }} />
              <button className="btn-primary" style={{ width: "100%", justifyContent: "center" }}
                disabled={loading || !connected || !pbsHash || !pbsAmount || !pbsClaimant || !pbsExpiry || !pbsEscrow}
                onClick={() => commitProbabilistic(pbsHash, parseInt(pbsAmount), pbsClaimant, parseInt(pbsExpiry), pbsEscrow)}>
                {loading ? "Committing..." : "Create Commitment →"}
              </button>
            </div>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "8px" }}>HOW PBS WORKS</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
                {["01 — Issuer locks funds + condition hash on-chain", "02 — Claimant submits matching proof", "03 — Funds release automatically on proof match", "04 — No intermediary. Mathematical settlement."].map(s => (
                  <p key={s} style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--text-3)", letterSpacing: "0.06em" }}>{s}</p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APC */}
      {tab === "apc" && (
        <div>
          <TxResult txHash={txHash} error={error} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "32px" }}>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>OPEN CHANNEL</p>
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>COUNTERPARTY</label>
              <input className="input" value={apcCounterparty} onChange={e => setApcCounterparty(e.target.value)} placeholder="Service provider pubkey" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>DEPOSIT AMOUNT</label>
              <input className="input" value={apcDeposit} onChange={e => setApcDeposit(e.target.value)} placeholder="0" type="number" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>TIMEOUT SLOTS</label>
              <input className="input" value={apcTimeout} onChange={e => setApcTimeout(e.target.value)} placeholder="100000" type="number" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>CHANNEL ID (unique u64)</label>
              <input className="input" value={apcChannelId} onChange={e => setApcChannelId(e.target.value)} placeholder={String(Date.now())} type="number" style={{ marginBottom: "16px" }} />
              <button className="btn-primary" style={{ width: "100%", justifyContent: "center" }}
                disabled={loading || !connected || !apcCounterparty || !apcDeposit}
                onClick={() => openChannel(apcCounterparty, parseInt(apcDeposit), parseInt(apcTimeout), parseInt(apcChannelId || String(Date.now())))}>
                {loading ? "Opening..." : "Open Channel →"}
              </button>
            </div>
            <div className="card" style={{ padding: "24px" }}>
              <p className="section-label" style={{ marginBottom: "16px" }}>SUBMIT WORK PROOF</p>
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>CHANNEL ID</label>
              <input className="input" placeholder="Channel ID" style={{ marginBottom: "10px" }} />
              <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>OUTPUT HASH (sha256 hex)</label>
              <input className="input" value={apcProofHash} onChange={e => setApcProofHash(e.target.value)} placeholder="sha256 of work output" style={{ marginBottom: "16px" }} />
              <button className="btn-outline" style={{ width: "100%", justifyContent: "center" }} disabled={loading || !connected}>
                Submit Proof
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Travel Rule */}
      {tab === "travel" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "16px" }}>VASP REGISTRY</p>
            <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>VASP PUBKEY</label>
            <input className="input" placeholder="VASP authority pubkey" style={{ marginBottom: "10px" }} />
            <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>VASP NAME</label>
            <input className="input" placeholder="e.g. Binance" style={{ marginBottom: "16px" }} />
            <button className="btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Register VASP →</button>
          </div>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "16px" }}>THRESHOLD CONFIG</p>
            <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>TRAVEL RULE THRESHOLD (USD)</label>
            <input className="input" placeholder="1000" type="number" style={{ marginBottom: "16px" }} />
            <button className="btn-outline" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Update Threshold</button>
          </div>
        </div>
      )}

      {/* Reserve */}
      {tab === "reserve" && (
        <div>
          <div className="card" style={{ padding: "24px", marginBottom: "16px" }}>
            <p className="section-label" style={{ marginBottom: "12px" }}>PROOF OF RESERVES</p>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", color: "var(--text-2)" }}>
                Reserve attestation is submitted on-chain by the reserve authority.
              </p>
              <button className="btn-outline" style={{ padding: "4px 10px", fontSize: "10px" }} disabled={!connected}>Submit Attestation</button>
            </div>
          </div>
        </div>
      )}

      {/* Settings */}
      {tab === "settings" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "16px" }}>AUTHORITY ROTATION</p>
            <label className="section-label" style={{ display: "block", marginBottom: "4px" }}>NEW AUTHORITY</label>
            <input className="input" placeholder="New authority pubkey" style={{ marginBottom: "16px" }} />
            <button className="btn-outline" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Propose Rotation</button>
          </div>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "16px" }}>CONNECTED WALLET</p>
            {wallet.publicKey ? (
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-2)", wordBreak: "break-all" }}>{wallet.publicKey.toBase58()}</p>
            ) : (
              <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "11px", color: "var(--text-3)" }}>Not connected</p>
            )}
          </div>
          <div className="card" style={{ padding: "24px", gridColumn: "1 / -1" }}>
            <p className="section-label" style={{ marginBottom: "12px" }}>PROGRAM INFO</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div>
                <p className="section-label" style={{ marginBottom: "4px" }}>MINT</p>
                <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--text-2)", wordBreak: "break-all" }}>{params.address}</p>
              </div>
              <div>
                <p className="section-label" style={{ marginBottom: "4px" }}>NETWORK</p>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <div className="pulse-dot" />
                  <p style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "10px", color: "var(--green)" }}>DEVNET</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mint tab */}
      {tab === "mint" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "20px" }}>MINT TOKENS</p>
            <label className="section-label" style={{ display: "block", marginBottom: "6px" }}>RECIPIENT TOKEN ACCOUNT</label>
            <input className="input" placeholder="Recipient token account" style={{ marginBottom: "12px" }} />
            <label className="section-label" style={{ display: "block", marginBottom: "6px" }}>AMOUNT</label>
            <input className="input" placeholder="0" type="number" style={{ marginBottom: "20px" }} />
            <button className="btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Mint Tokens →</button>
          </div>
          <div className="card" style={{ padding: "24px" }}>
            <p className="section-label" style={{ marginBottom: "20px" }}>BURN TOKENS</p>
            <label className="section-label" style={{ display: "block", marginBottom: "6px" }}>SOURCE TOKEN ACCOUNT</label>
            <input className="input" placeholder="Source token account" style={{ marginBottom: "12px" }} />
            <label className="section-label" style={{ display: "block", marginBottom: "6px" }}>AMOUNT</label>
            <input className="input" placeholder="0" type="number" style={{ marginBottom: "20px" }} />
            <button className="btn-outline" style={{ width: "100%", justifyContent: "center" }} disabled={!connected}>Burn Tokens</button>
          </div>
          <TxResult txHash={txHash} error={error} />
        </div>
      )}
    </div>
  );
}
