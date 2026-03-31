export const PROGRAM_ID = "2haUR6bUPcWXkCG9bZCPvVJYvtkGRDHnLtX1X1j9zbUY";
export const NETWORK = "devnet";

export const FEATURE_FLAGS = [
  { bit: 0, name: "CIRCUIT_BREAKER", label: "Circuit Breaker", description: "Halts all mint/transfer/burn operations when triggered.", presets: [1,2,3] },
  { bit: 1, name: "SPEND_POLICY", label: "Spend Policy", description: "Caps per-transaction transfer amount at a configurable limit.", presets: [2,3] },
  { bit: 2, name: "DAO_COMMITTEE", label: "DAO Committee", description: "Requires on-chain governance proposal for privileged admin actions.", presets: [3] },
  { bit: 3, name: "YIELD_COLLATERAL", label: "Yield Collateral", description: "Allows yield-bearing tokens (stSOL, mSOL) as CDP collateral.", presets: [3] },
  { bit: 4, name: "ZK_COMPLIANCE", label: "ZK Compliance", description: "Transfers require a valid zero-knowledge verification record.", presets: [2,3] },
  { bit: 5, name: "CONFIDENTIAL_TRANSFERS", label: "Confidential Transfers", description: "Encrypts transfer amounts. Issuer holds auditor key for decryption.", presets: [2,3] },
  { bit: 6, name: "TRAVEL_RULE", label: "Travel Rule", description: "Enforces VASP-to-VASP travel rule compliance above threshold.", presets: [2,3] },
  { bit: 7, name: "SANCTIONS_ORACLE", label: "Sanctions Oracle", description: "Real-time sanctions screening via on-chain oracle at transfer hook.", presets: [2,3] },
  { bit: 8, name: "ZK_CREDENTIALS", label: "ZK Credentials", description: "Requires ZK credential proof for transfer authorization.", presets: [2,3] },
  { bit: 9, name: "PID_FEE_CONTROL", label: "PID Stability Fee", description: "Automatically adjusts stability fee based on peg drift.", presets: [3] },
  { bit: 10, name: "GRAD_LIQUIDATION_BONUS", label: "Graduated Liquidation Bonus", description: "Increases liquidation incentives as position health worsens.", presets: [3] },
  { bit: 11, name: "PSM_DYNAMIC_FEES", label: "PSM Dynamic Fees", description: "Adjusts PSM fees dynamically via curve rather than fixed rate.", presets: [3] },
  { bit: 12, name: "WALLET_RATE_LIMITS", label: "Wallet Rate Limits", description: "Per-wallet transfer limits enforced at the hook level.", presets: [2,3] },
  { bit: 13, name: "SQUADS_AUTHORITY", label: "Squads Multisig", description: "Squads V4 multisig as program authority. Irreversible once set.", presets: [3] },
  { bit: 15, name: "REQUIRE_OWNER_CONSENT", label: "Owner Consent", description: "Permanent delegate transfers require explicit owner consent PDA.", presets: [2,3] },
  { bit: 16, name: "POR_HALT_ON_BREACH", label: "Reserve Halt on Breach", description: "Minting halts if proof-of-reserves ratio falls below threshold.", presets: [3] },
  { bit: 17, name: "BRIDGE_ENABLED", label: "Cross-Chain Bridge", description: "Enables bridge_out and bridge_in instructions.", presets: [3] },
  { bit: 18, name: "MARKET_MAKER_HOOKS", label: "Market Maker Hooks", description: "Whitelisted market makers can mint/burn for peg management.", presets: [3] },
  { bit: 19, name: "AGENT_PAYMENT_CHANNEL", label: "Agent Payment Channels", description: "Enables trustless payment channels between automated agents.", presets: [2,3] },
  { bit: 20, name: "PROBABILISTIC_MONEY", label: "Probabilistic Balance Standard", description: "Pay-on-proof primitive. Funds release on condition hash match.", presets: [2,3] },
  { bit: 21, name: "INSURANCE_VAULT_REQUIRED", label: "Insurance Vault", description: "Minting blocked until insurance vault is adequately seeded.", presets: [3] },
  { bit: 22, name: "MULTI_ORACLE_CONSENSUS", label: "Multi-Oracle Consensus", description: "Requires two price feeds to agree before accepting a price.", presets: [3] },
  { bit: 23, name: "REDEMPTION_QUEUE", label: "Redemption Queue", description: "Front-run-protected FIFO redemption queue.", presets: [3] },
  { bit: 24, name: "LEGAL_REGISTRY", label: "Legal Entity Registry", description: "On-chain issuer legal entity details for regulatory verification.", presets: [2,3] },
];

export const PRESETS = [
  {
    id: 1,
    name: "SSS-1",
    label: "Minimal",
    description: "Token-2022 mint with freeze authority, pause, and metadata. The foundation — nothing more, nothing extra.",
    features: ["Mint & Burn", "Freeze Authority", "Pause", "Metadata"],
    flags: [],
    color: "#f5f5f0",
  },
  {
    id: 2,
    name: "SSS-2",
    label: "Compliant",
    description: "Everything in SSS-1 plus transfer hooks with fail-closed blacklist enforcement, permanent delegate, and compliance layer.",
    features: ["Transfer Hooks (fail-closed)", "Blacklist Enforcement", "Permanent Delegate", "Travel Rule", "Sanctions Oracle"],
    flags: [0, 1, 4, 6, 7, 12, 15, 19, 20, 24],
    color: "#60a5fa",
  },
  {
    id: 3,
    name: "SSS-3",
    label: "Reserve-Backed",
    description: "Full reserve-backed CDP vault. Requires Squads V4 multisig. Every compliance and security feature available.",
    features: ["CDP Vault", "Squads Multisig Required", "On-Chain Reserve Attestation", "All SSS-2 Features"],
    flags: [0, 1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 15, 16, 21, 22, 23, 24],
    color: "#f59e0b",
  },
];
