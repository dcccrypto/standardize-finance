/**
 * SSS-111: Agent Payment Channel (APC) TypeScript SDK Module
 *
 * Wraps the on-chain `open_channel`, `submit_work_proof`, `propose_settle`,
 * `countersign_settle`, `dispute`, and `force_close` instructions for the
 * Agent Payment Channel primitive (SSS-111).
 *
 * PaymentChannel PDA seeds: [b"apc-channel", config, channel_id_le8]
 *
 * The APC is a bilateral payment channel between two agents:
 * - **Opener** (typically the Hirer/Agent A): deposits stablecoins and
 *   opens the channel.
 * - **Counterparty** (typically the Worker/Agent B): accepts the channel,
 *   submits work proofs, and initiates settlement.
 *
 * Channels settle cooperatively (both sign) or unilaterally after a timeout
 * (force_close). Disputes may be raised by either party.
 *
 * @example
 * ```ts
 * import { AgentPaymentChannelModule, DisputePolicy, ApcProofType } from '@sss/sdk';
 *
 * const apc = new AgentPaymentChannelModule(provider, programId);
 *
 * const { channelId, txSig } = await apc.openChannel({
 *   mint,
 *   counterparty: agentBPubkey,
 *   deposit: new BN(0),
 *   disputePolicy: DisputePolicy.TimeoutFallback,
 *   timeoutSlots: new BN(500),
 * });
 *
 * const txSig2 = await apc.submitWorkProof(channelId, {
 *   mint,
 *   taskHash: sha256('summarize X'),
 *   outputHash: sha256('summary text'),
 *   proofType: ApcProofType.HashProof,
 * });
 * ```
 */
import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider, BN } from '@coral-xyz/anchor';
/** PDA seed for PaymentChannel accounts. */
export declare const APC_CHANNEL_SEED: Buffer<ArrayBuffer>;
/** PDA seed for StablecoinConfig (shared with PBS module). */
export declare const APC_CONFIG_SEED: Buffer<ArrayBuffer>;
/** PDA seed for ProposedSettlement account. Seeds: [b"apc-settle", channel_pda]. */
export declare const APC_SETTLE_SEED: Buffer<ArrayBuffer>;
/**
 * Feature flag bit for the Agent Payment Channel primitive.
 *
 * Matches `FLAG_AGENT_PAYMENT_CHANNEL` in `state.rs` (bit 19 = 1 << 19).
 * Must be set on `StablecoinConfig.feature_flags` before any APC channel
 * may be opened. `openChannel()` checks this pre-flight.
 */
export declare const FLAG_AGENT_PAYMENT_CHANNEL: bigint;
/**
 * Dispute resolution policy for a payment channel.
 *
 * - `TimeoutFallback` — if the counterparty does not countersign within
 *   `timeout_slots`, the opener may force-close and receive back their deposit.
 * - `MajorityOracle` — a 2-of-3 oracle committee adjudicates the dispute.
 * - `ArbitratorKey` — a named arbitrator pubkey resolves the dispute.
 */
export declare enum DisputePolicy {
    TimeoutFallback = 0,
    MajorityOracle = 1,
    ArbitratorKey = 2
}
/**
 * Proof type submitted by the worker to verify task completion.
 *
 * - `HashProof` — SHA-256 hash of output matches `task_hash`. Simple, fast.
 * - `ZkSnarkProof` — ZK-SNARK output hash verified on-chain (future).
 * - `OracleAttestation` — A registered oracle attests to task completion.
 */
export declare enum ApcProofType {
    HashProof = 0,
    ZkSnarkProof = 1,
    OracleAttestation = 2
}
/**
 * Lifecycle status of a PaymentChannel.
 */
export declare enum ChannelStatus {
    Open = 0,
    PendingSettle = 1,
    Settled = 2,
    Disputed = 3,
    ForceClosed = 4
}
/**
 * On-chain PaymentChannel account state.
 */
export interface PaymentChannel {
    /** Config PDA this channel belongs to. */
    config: PublicKey;
    /** Opener's public key (typically the hirer/Agent A). */
    opener: PublicKey;
    /** Counterparty's public key (typically the worker/Agent B). */
    counterparty: PublicKey;
    /** SSS stablecoin mint. */
    stableMint: PublicKey;
    /** Opener's deposit (may be 0 for fee-only channels). */
    deposit: bigint;
    /** Amount the opener has agreed to pay upon settlement. */
    settleAmount: bigint;
    /** Dispute resolution policy. */
    disputePolicy: DisputePolicy;
    /** Number of slots before the opener may force-close. */
    timeoutSlots: bigint;
    /** Slot when `proposeSettle` was called (0 if not yet proposed). */
    settleProposedAt: bigint;
    /** Hash of the submitted work output (0 if none yet). */
    lastOutputHash: Uint8Array;
    /** Proof type of the last submitted work proof. */
    lastProofType: ApcProofType;
    /** Monotonic channel id (unique per config). */
    channelId: bigint;
    /** Current channel lifecycle status. */
    status: ChannelStatus;
    /** Whether the opener has signed the settlement. */
    openerSigned: boolean;
    /** Whether the counterparty has signed the settlement. */
    counterpartySigned: boolean;
    /** PDA bump seed. */
    bump: number;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.openChannel}.
 */
export interface OpenChannelParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Counterparty (worker) public key. */
    counterparty: PublicKey;
    /** Initial deposit from opener (may be 0 for fee-only channels). */
    deposit: BN;
    /** Dispute resolution policy. */
    disputePolicy: DisputePolicy;
    /** Slots before opener may force-close after a settle proposal. */
    timeoutSlots: BN;
    /** Unique channel id (u64, caller-managed for uniqueness). */
    channelId: BN;
    /** Opener's token account (source of deposit). Defaults to ATA. */
    openerTokenAccount?: PublicKey;
    /** Channel escrow token account (owned by channel PDA, pre-created). */
    escrowTokenAccount?: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Return value of {@link AgentPaymentChannelModule.openChannel}.
 */
export interface OpenChannelResult {
    /** Channel id identifying this channel. */
    channelId: BN;
    /** Transaction signature. */
    txSig: TransactionSignature;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.submitWorkProof}.
 */
export interface SubmitWorkProofParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Config PDA (optional — derived from mint if omitted). */
    config?: PublicKey;
    /** Channel initiator/opener public key (required to derive channel PDA). Defaults to signer. */
    initiator?: PublicKey;
    /** 32-byte hash of the task specification (e.g. sha256 of task description). */
    taskHash: Uint8Array | Buffer;
    /** 32-byte hash of the output (e.g. sha256 of result). */
    outputHash: Uint8Array | Buffer;
    /** Proof type indicating how verification should proceed. */
    proofType: ApcProofType;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.proposeSettle}.
 */
export interface ProposeSettleParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Config PDA (optional). */
    config?: PublicKey;
    /** Channel initiator/opener public key (required to derive channel PDA). Defaults to signer. */
    initiator?: PublicKey;
    /** Amount the counterparty proposes to receive. */
    amount: BN;
    /** Escrow token account (if deposit > 0). */
    escrowTokenAccount?: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.countersignSettle}.
 */
export interface CountersignSettleParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Config PDA (optional). */
    config?: PublicKey;
    /** Channel initiator/opener public key (required to derive channel PDA). Defaults to signer. */
    initiator?: PublicKey;
    /** Settlement amount (must match the proposed_settlement.amount on-chain). Defaults to 0. */
    amount?: number;
    /** Opener's token account (receives opener's portion). */
    openerTokenAccount?: PublicKey;
    /** Counterparty's token account (receives counterparty's portion). */
    counterpartyTokenAccount?: PublicKey;
    /** Escrow token account (source of funds). */
    escrowTokenAccount?: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.dispute}.
 */
export interface DisputeParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Config PDA (optional). */
    config?: PublicKey;
    /** Channel initiator/opener public key (required to derive channel PDA). Defaults to signer. */
    initiator?: PublicKey;
    /** 32-byte hash of evidence supporting the dispute. */
    evidenceHash: Uint8Array | Buffer;
}
/**
 * Parameters for {@link AgentPaymentChannelModule.forceClose}.
 */
export interface ForceCloseParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Config PDA (optional). */
    config?: PublicKey;
    /** Channel initiator/opener public key (required to derive channel PDA). Defaults to signer. */
    initiator?: PublicKey;
    /** Opener's token account (receives full deposit refund on force close). */
    openerTokenAccount?: PublicKey;
    /** Escrow token account (source of funds). */
    escrowTokenAccount?: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Derive the `StablecoinConfig` PDA for a given mint.
 * Seeds: `[b"stablecoin-config", mint]`
 */
export declare function deriveApcConfigPda(mint: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Derive the `PaymentChannel` PDA for a given config + channel id.
 * Seeds: `[b"apc-channel", config, channel_id_le8]`
 */
export declare function deriveChannelPda(initiator: PublicKey, channelId: BN, programId: PublicKey): [PublicKey, number];
/**
 * SDK wrapper for the SSS-111 Agent Payment Channel on-chain program.
 *
 * An APC enables two agents to transact off-chain trust-minimally:
 * the opener deposits stablecoins, the worker submits work proofs, and
 * settlement flows based on cooperative signing or a timeout + dispute policy.
 */
export declare class AgentPaymentChannelModule {
    readonly provider: AnchorProvider;
    readonly programId: PublicKey;
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Open a new agent payment channel.
     *
     * Creates a `PaymentChannel` PDA and optionally transfers `deposit` tokens
     * into the channel escrow (useful for pre-funding worker compensation).
     * A zero-deposit channel is valid — settlement may pull from PBS instead.
     *
     * @param params - See {@link OpenChannelParams}.
     * @returns `{ channelId, txSig }`.
     */
    openChannel(params: OpenChannelParams): Promise<OpenChannelResult>;
    /**
     * Submit a work proof for a channel task.
     *
     * The worker (counterparty) records the `taskHash` and `outputHash` on-chain,
     * enabling the opener to verify work before calling `proposeSettle`.
     *
     * Only the channel counterparty may call this. The `outputHash` must match
     * whatever the opener expects (agreed off-chain before task start).
     *
     * @param channelId - The channel id.
     * @param params    - Task and output hashes, proof type, accounts.
     * @returns Transaction signature.
     */
    submitWorkProof(channelId: BN, params: SubmitWorkProofParams): Promise<TransactionSignature>;
    /**
     * Propose a settlement amount for the channel.
     *
     * Either party may call this to initiate settlement. Sets `settle_amount`
     * and `settle_proposed_at`, records the proposer's signature, and transitions
     * to `PendingSettle`.
     *
     * The counterparty should call `countersignSettle` to complete cooperative
     * settlement. If they don't respond within `timeout_slots`, the opener may
     * call `forceClose`.
     *
     * @param channelId - The channel id.
     * @param params    - Amount and accounts.
     * @returns Transaction signature.
     */
    proposeSettle(channelId: BN, params: ProposeSettleParams): Promise<TransactionSignature>;
    /**
     * Countersign a settlement proposal and execute token transfers.
     *
     * When both parties have signed, the channel transitions to `Settled` and
     * tokens are distributed: `settle_amount` to counterparty, remainder to opener.
     *
     * @param channelId - The channel id.
     * @param params    - Token accounts for distribution.
     * @returns Transaction signature.
     */
    countersignSettle(channelId: BN, params: CountersignSettleParams): Promise<TransactionSignature>;
    /**
     * Raise a dispute on a channel.
     *
     * Either party may call this to halt settlement and trigger dispute resolution.
     * Submits a 32-byte `evidenceHash` (e.g. sha256 of off-chain evidence).
     * The channel transitions to `Disputed`.
     *
     * Resolution depends on `dispute_policy`:
     * - `TimeoutFallback` — opener receives full refund after `timeout_slots`.
     * - `MajorityOracle` — oracle committee adjudicates.
     * - `ArbitratorKey` — named arbitrator signs resolution.
     *
     * @param channelId - The channel id.
     * @param params    - Evidence hash and accounts.
     * @returns Transaction signature.
     */
    dispute(channelId: BN, params: DisputeParams): Promise<TransactionSignature>;
    /**
     * Force-close a channel after the settle timeout has elapsed.
     *
     * Only the opener may call this, and only when:
     * - Channel is in `PendingSettle` AND
     * - `clock.slot >= settle_proposed_at + timeout_slots`
     *
     * On force-close, the opener receives the full escrow balance back.
     *
     * @param channelId - The channel id.
     * @param params    - Token accounts.
     * @returns Transaction signature.
     */
    forceClose(channelId: BN, params: ForceCloseParams): Promise<TransactionSignature>;
    /**
     * Fetch and decode a `PaymentChannel` account from on-chain state.
     *
     * @param mint      - The stablecoin mint.
     * @param channelId - The channel id.
     * @returns Decoded {@link PaymentChannel}.
     * @throws When the channel account is not found.
     */
    getChannel(mint: PublicKey, channelId: BN, initiator?: PublicKey): Promise<PaymentChannel>;
    /**
     * Check whether the timeout for force-close has elapsed.
     *
     * @param channel     - Decoded channel state.
     * @param currentSlot - Current Solana slot (from `connection.getSlot()`).
     * @returns `true` if the channel is past its timeout and opener may force-close.
     */
    isForceCloseEligible(channel: PaymentChannel, currentSlot: bigint): boolean;
    /**
     * Check whether a channel is in a terminal state (no further mutations).
     * Terminal = `Settled` or `ForceClosed`.
     */
    isTerminal(channel: PaymentChannel): boolean;
    /** Derive the `StablecoinConfig` PDA for a mint. */
    configPda(mint: PublicKey): [PublicKey, number];
    /** Derive the `PaymentChannel` PDA for an initiator + channel id. */
    channelPda(initiator: PublicKey, channelId: BN): [PublicKey, number];
    /**
     * Decode raw account bytes into a {@link PaymentChannel}.
     *
     * PaymentChannel layout (after 8-byte Anchor discriminator):
     *   config:              Pubkey   [32]
     *   opener:              Pubkey   [32]
     *   counterparty:        Pubkey   [32]
     *   stable_mint:         Pubkey   [32]
     *   deposit:             u64      [8]
     *   settle_amount:       u64      [8]
     *   dispute_policy:      u8       [1]
     *   timeout_slots:       u64      [8]
     *   settle_proposed_at:  u64      [8]
     *   last_output_hash:    [u8;32]  [32]
     *   last_proof_type:     u8       [1]
     *   channel_id:          u64      [8]
     *   status:              u8       [1]
     *   opener_signed:       bool     [1]
     *   counterparty_signed: bool     [1]
     *   bump:                u8       [1]
     *   Total: 8 + 4*32 + 4*8 + 32 + 6 = 8 + 128 + 32 + 32 + 14 = 214
     */
    static decodeChannel(data: Buffer): PaymentChannel;
    private _deriveAta;
}
//# sourceMappingURL=AgentPaymentChannelModule.d.ts.map