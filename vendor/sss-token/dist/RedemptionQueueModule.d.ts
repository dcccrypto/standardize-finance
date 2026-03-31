import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider, BN } from '@coral-xyz/anchor';
/**
 * Bit flag for the Redemption Queue feature (SSS).
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, the redemption
 * queue is active.  Users can enqueue stable-token redemptions, and keepers
 * process them in strict FIFO order after the mandatory delay.
 *
 * Matches `FLAG_REDEMPTION_QUEUE` in the Anchor program (bit 23 = 0x800000).
 *
 * @example
 * ```ts
 * const active = featureFlags.isFeatureFlagSet(mint, FLAG_REDEMPTION_QUEUE);
 * ```
 */
export declare const FLAG_REDEMPTION_QUEUE: bigint;
/**
 * Parameters for `initRedemptionQueue`.
 */
export interface InitRedemptionQueueParams {
    /** The stablecoin mint. */
    mint: PublicKey;
}
/**
 * Parameters for `enqueueRedemption`.
 */
export interface EnqueueRedemptionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** Amount of stable tokens to redeem (base units). */
    amount: BN | number;
    /** User's stable-token ATA that will be debited. */
    userStableAta: PublicKey;
    /** The stable-token mint (SPL Token-2022). */
    stableMint: PublicKey;
    /** SPL Token program ID (Token-2022 or legacy). */
    tokenProgram: PublicKey;
}
/**
 * Parameters for `processRedemption`.
 */
export interface ProcessRedemptionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** The queue index (u64) of the entry to process. */
    queueIndex: BN | number;
    /** Reserve vault token account (collateral source). */
    reserveVault: PublicKey;
    /** Authority that signs the collateral transfer out of the reserve vault. */
    reserveVaultAuthority: PublicKey;
    /** User's collateral ATA that will receive the payout. */
    userCollateralAta: PublicKey;
    /** The stable-token mint (must be writable for burning). */
    stableMint: PublicKey;
    /** The collateral mint. */
    collateralMint: PublicKey;
    /** SPL Token program ID. */
    tokenProgram: PublicKey;
}
/**
 * Parameters for `cancelRedemption`.
 */
export interface CancelRedemptionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** The queue index (u64) of the entry to cancel. */
    queueIndex: BN | number;
    /** User's stable-token ATA that will receive the refund. */
    userStableAta: PublicKey;
    /** The stable-token mint. */
    stableMint: PublicKey;
    /** SPL Token program ID. */
    tokenProgram: PublicKey;
}
/**
 * Parameters for `updateRedemptionQueue`.
 */
export interface UpdateRedemptionQueueParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** Override the minimum delay (in slots) before a queued entry may be processed. */
    minDelaySlots?: BN | number | null;
    /** Override the maximum queue depth. */
    maxQueueDepth?: BN | number | null;
    /** Override the per-slot redemption cap in basis points. */
    maxRedemptionPerSlotBps?: number | null;
    /** Override the keeper reward in lamports. */
    keeperRewardLamports?: BN | number | null;
}
/**
 * Parameters for `compactRedemptionHead`.
 */
export interface CompactRedemptionHeadParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** The queue index of the cancelled/fulfilled head entry to skip. */
    headIndex: BN | number;
}
/**
 * RedemptionQueueModule — SDK client for the SSS Redemption Queue system.
 *
 * Wraps the following Anchor instructions:
 * - `init_redemption_queue`   — Authority initialises the queue PDA.
 * - `enqueue_redemption`      — User locks stable tokens into a per-entry escrow.
 * - `process_redemption`      — Keeper processes a queued entry after min_delay_slots.
 * - `cancel_redemption`       — Owner cancels their pending redemption entry.
 * - `update_redemption_queue` — Authority updates queue parameters.
 * - `compact_redemption_head` — Permissionless: advance queue head past cancelled entries.
 *
 * ## Workflow
 * 1. Admin calls `initRedemptionQueue` once (requires `FLAG_REDEMPTION_QUEUE` set).
 * 2. Users call `enqueueRedemption` to lock stable tokens and join the queue.
 * 3. After `min_delay_slots`, a keeper calls `processRedemption` for each entry.
 * 4. Users may call `cancelRedemption` to reclaim their stable tokens.
 * 5. If a head entry is cancelled/fulfilled and blocking the queue, anyone can
 *    call `compactRedemptionHead` to advance the pointer.
 *
 * @example
 * ```ts
 * import { RedemptionQueueModule, FLAG_REDEMPTION_QUEUE } from '@sss/sdk';
 *
 * const rq = new RedemptionQueueModule(provider, programId);
 *
 * // 1. Init (admin)
 * await rq.initRedemptionQueue({ mint });
 *
 * // 2. User enqueues
 * await rq.enqueueRedemption({ mint, amount: new BN(1_000_000), userStableAta, stableMint, tokenProgram });
 *
 * // 3. Keeper processes (after delay)
 * await rq.processRedemption({ mint, queueIndex: new BN(0), reserveVault, reserveVaultAuthority, userCollateralAta, stableMint, collateralMint, tokenProgram });
 *
 * // 4. Compact stale head (permissionless)
 * await rq.compactRedemptionHead({ mint, headIndex: new BN(0) });
 * ```
 */
export declare class RedemptionQueueModule {
    private readonly provider;
    private readonly programId;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    static readonly REDEMPTION_QUEUE_SEED: Buffer<ArrayBuffer>;
    static readonly REDEMPTION_ENTRY_SEED: Buffer<ArrayBuffer>;
    static readonly QUEUE_ESCROW_SEED: Buffer<ArrayBuffer>;
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `RedemptionQueue` PDA for the given mint.
     *
     * Seeds: `[b"redemption-queue", config_pubkey]`
     */
    getRedemptionQueuePda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive a `RedemptionEntry` PDA for a specific queue index.
     *
     * Seeds: `[b"redemption-entry", config_pubkey, queue_index.to_le_bytes()]`
     */
    getRedemptionEntryPda(mint: PublicKey, queueIndex: BN | number): [PublicKey, number];
    /**
     * Derive the per-entry escrow token account PDA for a specific queue index.
     *
     * Seeds: `[b"queue-escrow", config_pubkey, queue_index.to_le_bytes()]`
     */
    getEscrowStablePda(mint: PublicKey, queueIndex: BN | number): [PublicKey, number];
    /**
     * Initialise the `RedemptionQueue` PDA for this mint.
     *
     * Calls `init_redemption_queue` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.  Requires `FLAG_REDEMPTION_QUEUE` to be set first.
     *
     * @param params  `{ mint }`
     * @returns       Transaction signature.
     */
    initRedemptionQueue(params: InitRedemptionQueueParams): Promise<TransactionSignature>;
    /**
     * Enqueue a redemption request.
     *
     * Caller locks `amount` stable tokens into a per-entry escrow and records
     * the slot for front-run protection.  Calls `enqueue_redemption`.
     *
     * @param params  `{ mint, amount, userStableAta, stableMint, tokenProgram }`
     * @returns       Transaction signature.
     */
    enqueueRedemption(params: EnqueueRedemptionParams): Promise<TransactionSignature>;
    /**
     * Process a queued redemption entry.
     *
     * Keeper calls this after `min_delay_slots` have elapsed.  Releases
     * collateral to the redeemer and pays the keeper reward in lamports.
     * Calls `process_redemption`.
     *
     * @param params  Full set of accounts required by the instruction.
     * @returns       Transaction signature.
     */
    processRedemption(params: ProcessRedemptionParams): Promise<TransactionSignature>;
    /**
     * Cancel a pending redemption entry.
     *
     * Only the original redeemer (owner) may cancel.  Returns locked stable
     * tokens to the caller.  Calls `cancel_redemption`.
     *
     * @param params  `{ mint, queueIndex, userStableAta, stableMint, tokenProgram }`
     * @returns       Transaction signature.
     */
    cancelRedemption(params: CancelRedemptionParams): Promise<TransactionSignature>;
    /**
     * Update `RedemptionQueue` parameters (authority-only).
     *
     * All fields are `Option<T>`: pass `null` or omit to leave unchanged.
     * Calls `update_redemption_queue`.
     *
     * @param params  `{ mint, minDelaySlots?, maxQueueDepth?, maxRedemptionPerSlotBps?, keeperRewardLamports? }`
     * @returns       Transaction signature.
     */
    updateRedemptionQueue(params: UpdateRedemptionQueueParams): Promise<TransactionSignature>;
    /**
     * Advance the queue head past a cancelled or fulfilled entry.
     *
     * Permissionless — any caller (keeper) may call this to unblock the strict-FIFO
     * queue when the head entry has been cancelled or already fulfilled.
     * Calls `compact_redemption_head`.
     *
     * @param params  `{ mint, headIndex }`
     * @returns       Transaction signature.
     */
    compactRedemptionHead(params: CompactRedemptionHeadParams): Promise<TransactionSignature>;
    /**
     * Lazy-load + cache the Anchor program instance.
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=RedemptionQueueModule.d.ts.map