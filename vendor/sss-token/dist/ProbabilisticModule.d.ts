/**
 * SSS-111: Probabilistic Balance Standard (PBS) TypeScript SDK Module
 *
 * Wraps the on-chain `commit_probabilistic`, `prove_and_resolve`,
 * `partial_resolve`, and `expire_and_refund` instructions introduced in
 * SSS-109.
 *
 * ProbabilisticVault PDA seeds: [b"pbs-vault", config, commitment_id_le8]
 * Feature flag: FLAG_PROBABILISTIC_MONEY (1 << 20) must be set on StablecoinConfig.
 *
 * @example
 * ```ts
 * import { ProbabilisticModule } from '@sss/sdk';
 * import { createHash } from 'crypto';
 *
 * const pbs = new ProbabilisticModule(provider, programId);
 * const conditionHash = createHash('sha256').update('task: summarize X').digest();
 *
 * const { commitmentId, txSig } = await pbs.commitProbabilistic({
 *   amount: new BN(10_000_000),  // 10 USDC (6 decimals)
 *   conditionHash,
 *   expirySlot: new BN(currentSlot + 1000),
 *   claimant: agentBPubkey,
 * });
 *
 * // Later — claimant proves and releases funds:
 * const txSig2 = await pbs.proveAndResolve(commitmentId, conditionHash);
 * ```
 */
import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider, BN } from '@coral-xyz/anchor';
/**
 * Bit flag for the probabilistic money feature.
 *
 * Matches `FLAG_PROBABILISTIC_MONEY` in `state.rs` (bit 20 = 1 << 20).
 *
 * AUDIT3-B finding: prior value was `1n << 6n` (0x40) which matched
 * FLAG_TRAVEL_RULE (bit 6), not the actual on-chain constant (bit 20).
 * Any SDK call that checked this flag would silently pass/fail based on
 * the wrong flag bit.
 */
export declare const FLAG_PROBABILISTIC_MONEY: bigint;
/** PDA seed for ProbabilisticVault accounts. */
export declare const PBS_VAULT_SEED: Buffer<ArrayBuffer>;
/** PDA seed for StablecoinConfig (shared with other modules). */
export declare const PBS_CONFIG_SEED: Buffer<ArrayBuffer>;
/**
 * Lifecycle status of a ProbabilisticVault.
 * Mirrors `VaultStatus` in the Anchor program.
 */
export declare enum VaultStatus {
    Pending = 0,
    Resolved = 1,
    Expired = 2,
    PartiallyResolved = 3
}
/**
 * On-chain ProbabilisticVault account state.
 */
export interface ProbabilisticVault {
    /** Config PDA this vault belongs to. */
    config: PublicKey;
    /** Issuer who locked the funds. */
    issuer: PublicKey;
    /** Claimant authorised to receive funds on proof. */
    claimant: PublicKey;
    /** SSS stablecoin mint. */
    stableMint: PublicKey;
    /** Total tokens committed into escrow. */
    committedAmount: bigint;
    /** Amount released so far (sum of all partial + full releases). */
    resolvedAmount: bigint;
    /** SHA-256 / oracle hash the proof must match (32 bytes). */
    conditionHash: Uint8Array;
    /** Slot after which `expireAndRefund` is allowed. */
    expirySlot: bigint;
    /** Monotonic commitment id (caller-provided, unique per config). */
    commitmentId: bigint;
    /** Current vault lifecycle status. */
    status: VaultStatus;
    /** PDA bump seed. */
    bump: number;
}
/**
 * Parameters for {@link ProbabilisticModule.commitProbabilistic}.
 */
export interface CommitProbabilisticParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Amount in native token units (> 0). */
    amount: BN;
    /**
     * SHA-256 hash of the condition the claimant must prove (32 bytes).
     * Computed client-side before calling; must match the proof submitted later.
     */
    conditionHash: Uint8Array | Buffer;
    /** Slot after which the commitment can be expired and refunded. Must be > current slot. */
    expirySlot: BN;
    /**
     * Claimant's public key — the only wallet permitted to call `proveAndResolve`
     * or `partialResolve`.
     */
    claimant: PublicKey;
    /**
     * Issuer's token account (source of funds).
     * Defaults to the provider wallet's associated token account for `mint`.
     */
    issuerTokenAccount?: PublicKey;
    /**
     * Escrow token account (owned by the vault PDA, pre-created by client).
     * Pass an existing ATA or create one with `createEscrowTokenAccount()`.
     */
    escrowTokenAccount: PublicKey;
    /**
     * Commitment id — a u64 unique per config.
     * Caller is responsible for uniqueness; use `Date.now()` or a counter.
     */
    commitmentId: BN;
    /** Token program for the stablecoin mint (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Return value of {@link ProbabilisticModule.commitProbabilistic}.
 */
export interface CommitResult {
    /** The commitment id identifying this vault (same as `params.commitmentId`). */
    commitmentId: BN;
    /** Transaction signature. */
    txSig: TransactionSignature;
}
/**
 * Parameters for {@link ProbabilisticModule.proveAndResolve}.
 */
export interface ProveAndResolveParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Commitment id (from `CommitResult.commitmentId`). */
    commitmentId: BN;
    /** Config PDA (derive with `deriveConfigPda` or pass directly). */
    config?: PublicKey;
    /** Escrow token account (owned by the vault PDA). */
    escrowTokenAccount: PublicKey;
    /** Claimant's token account (receives the released funds). */
    claimantTokenAccount: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link ProbabilisticModule.partialResolve}.
 */
export interface PartialResolveParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Commitment id. */
    commitmentId: BN;
    /** Config PDA. */
    config?: PublicKey;
    /** Amount to release to the claimant (in native units). Remainder goes to issuer. */
    amount: BN;
    /** Escrow token account (owned by vault PDA). */
    escrowTokenAccount: PublicKey;
    /** Claimant's token account. */
    claimantTokenAccount: PublicKey;
    /** Issuer's token account (receives remainder). */
    issuerTokenAccount: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link ProbabilisticModule.expireAndRefund}.
 */
export interface ExpireAndRefundParams {
    /** SSS stablecoin mint. */
    mint: PublicKey;
    /** Commitment id. */
    commitmentId: BN;
    /** Config PDA. */
    config?: PublicKey;
    /** Escrow token account (owned by vault PDA). */
    escrowTokenAccount: PublicKey;
    /** Issuer's token account (receives refund). */
    issuerTokenAccount: PublicKey;
    /** Token program (default: TOKEN_2022_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Derive the `StablecoinConfig` PDA for a given mint.
 *
 * Seeds: `[b"stablecoin-config", mint]`
 */
export declare function derivePbsConfigPda(mint: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Derive the `ProbabilisticVault` PDA for a given config + commitment id.
 *
 * Seeds: `[b"pbs-vault", config, commitment_id_le8]`
 */
export declare function derivePbsVaultPda(config: PublicKey, commitmentId: BN, programId: PublicKey): [PublicKey, number];
/**
 * SDK wrapper for the SSS-109 Probabilistic Balance Standard on-chain program.
 *
 * Requires the `FLAG_PROBABILISTIC_MONEY` feature flag (`1 << 20`) to be set
 * on the `StablecoinConfig` PDA at initialize time.
 */
export declare class ProbabilisticModule {
    readonly provider: AnchorProvider;
    readonly programId: PublicKey;
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Lock stablecoin tokens in a `ProbabilisticVault` PDA conditioned on a
     * hash-based proof.
     *
     * The issuer transfers `amount` tokens from `issuerTokenAccount` to
     * `escrowTokenAccount` (owned by the vault PDA). The claimant can later call
     * `proveAndResolve` to release the full amount, `partialResolve` for a
     * partial release, or anyone can call `expireAndRefund` after `expirySlot`.
     *
     * @param params - See {@link CommitProbabilisticParams}.
     * @returns `{ commitmentId, txSig }` — the commitment id and transaction sig.
     * @throws When `amount` is zero.
     * @throws When `expirySlot` is not in the future.
     * @throws When `conditionHash` is not 32 bytes.
     */
    commitProbabilistic(params: CommitProbabilisticParams): Promise<CommitResult>;
    /**
     * Release the full vault balance to the claimant upon proof submission.
     *
     * Only the claimant (matching `vault.claimant`) may call this. The
     * `proofHash` must equal `vault.condition_hash` or the transaction reverts
     * with `ProofHashMismatch`.
     *
     * @param commitmentId        - The commitment id from `commitProbabilistic`.
     * @param proofHash           - 32-byte proof matching the condition hash.
     * @param params              - Additional account params.
     * @returns Transaction signature.
     * @throws When `proofHash` is not 32 bytes.
     */
    proveAndResolve(proofHash: Uint8Array | Buffer, params: ProveAndResolveParams): Promise<TransactionSignature>;
    /**
     * Partially release funds to the claimant; return the remainder to the issuer.
     *
     * Useful when the claimant delivered partial work and the issuer agrees to a
     * proportional payment. The vault transitions to `PartiallyResolved`.
     *
     * @param proofHash - 32-byte proof matching `vault.condition_hash`.
     * @param params    - Amounts and accounts.
     * @returns Transaction signature.
     * @throws When `amount` is zero or exceeds vault balance.
     */
    partialResolve(proofHash: Uint8Array | Buffer, params: PartialResolveParams): Promise<TransactionSignature>;
    /**
     * Refund the issuer after the vault has passed its expiry slot.
     *
     * Permissionless — anyone may call this once `clock.slot >= vault.expiry_slot`.
     * If the escrow is already empty (e.g. all funds were partially resolved), the
     * vault is simply marked `Expired`.
     *
     * @param params - Accounts and expiry details.
     * @returns Transaction signature.
     */
    expireAndRefund(params: ExpireAndRefundParams): Promise<TransactionSignature>;
    /**
     * Fetch and decode a `ProbabilisticVault` account from on-chain.
     *
     * Returns the full decoded vault state, including remaining balance,
     * condition hash, status, and expiry slot.
     *
     * @param mint         - The stablecoin mint.
     * @param commitmentId - The commitment id.
     * @returns Decoded {@link ProbabilisticVault}.
     * @throws When the vault account is not found.
     */
    getCommitment(mint: PublicKey, commitmentId: BN): Promise<ProbabilisticVault>;
    /**
     * Compute the remaining unlocked amount in a vault.
     * Off-chain replica of `ProbabilisticVault::remaining()`.
     *
     * @param vault - Decoded vault state.
     * @returns `committedAmount - resolvedAmount`.
     */
    remainingAmount(vault: ProbabilisticVault): bigint;
    /**
     * Returns `true` when the vault is in a terminal state (no further mutations).
     * Terminal = `Resolved` or `Expired`.
     */
    isTerminal(vault: ProbabilisticVault): boolean;
    /** Derive the `StablecoinConfig` PDA for a mint. */
    configPda(mint: PublicKey): [PublicKey, number];
    /** Derive the `ProbabilisticVault` PDA for a config + commitment id. */
    vaultPda(config: PublicKey, commitmentId: BN): [PublicKey, number];
    /**
     * Decode raw account bytes into a {@link ProbabilisticVault}.
     *
     * ProbabilisticVault layout (after 8-byte Anchor discriminator):
     *   config:           Pubkey  [32]
     *   issuer:           Pubkey  [32]
     *   claimant:         Pubkey  [32]
     *   stable_mint:      Pubkey  [32]
     *   committed_amount: u64     [8]
     *   resolved_amount:  u64     [8]
     *   condition_hash:   [u8;32] [32]
     *   expiry_slot:      u64     [8]
     *   commitment_id:    u64     [8]
     *   status:           u8      [1]
     *   bump:             u8      [1]
     *   Total: 8 + 32*4 + 8*4 + 32 + 2 = 8 + 128 + 32 + 32 + 2 = 202
     */
    static decodeVault(data: Buffer): ProbabilisticVault;
    /**
     * Derive an associated token address for a wallet + mint, using the given
     * token program.  Avoids a full @solana/spl-token import by computing it
     * manually via findProgramAddressSync.
     */
    private _getAssociatedTokenAddress;
}
//# sourceMappingURL=ProbabilisticModule.d.ts.map