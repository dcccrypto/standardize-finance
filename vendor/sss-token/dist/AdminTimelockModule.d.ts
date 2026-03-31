import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Operation kind: no pending operation.
 * SSS-085: matches `ADMIN_OP_NONE` in the Anchor program.
 */
export declare const ADMIN_OP_NONE = 0;
/**
 * Operation kind: transfer authority to a new pubkey.
 * SSS-085: matches `ADMIN_OP_TRANSFER_AUTHORITY` in the Anchor program.
 */
export declare const ADMIN_OP_TRANSFER_AUTHORITY = 1;
/**
 * Operation kind: set one or more feature-flag bits.
 * SSS-085: matches `ADMIN_OP_SET_FEATURE_FLAG` in the Anchor program.
 */
export declare const ADMIN_OP_SET_FEATURE_FLAG = 2;
/**
 * Operation kind: clear one or more feature-flag bits.
 * SSS-085: matches `ADMIN_OP_CLEAR_FEATURE_FLAG` in the Anchor program.
 */
export declare const ADMIN_OP_CLEAR_FEATURE_FLAG = 3;
/**
 * Default minimum timelock delay in slots (432 000 slots ≈ 2 Solana epochs ≈ 2 days).
 * SSS-085: matches `DEFAULT_ADMIN_TIMELOCK_DELAY` in the Anchor program.
 */
export declare const DEFAULT_ADMIN_TIMELOCK_DELAY = 432000n;
/**
 * Admin operation kind discriminant.
 */
export type AdminOpKind = typeof ADMIN_OP_NONE | typeof ADMIN_OP_TRANSFER_AUTHORITY | typeof ADMIN_OP_SET_FEATURE_FLAG | typeof ADMIN_OP_CLEAR_FEATURE_FLAG;
/**
 * Parameters for `proposeTimelockedOp`.
 */
export interface ProposeTimelockOpParams {
    /** The stablecoin mint whose config will be updated. */
    mint: PublicKey;
    /**
     * The operation kind:
     * - `ADMIN_OP_TRANSFER_AUTHORITY` (1) — set `target` to the new authority.
     * - `ADMIN_OP_SET_FEATURE_FLAG` (2) — set `param` to the flag bits to enable.
     * - `ADMIN_OP_CLEAR_FEATURE_FLAG` (3) — set `param` to the flag bits to clear.
     */
    opKind: AdminOpKind;
    /**
     * Generic u64 parameter.
     * Used as flag bits for `ADMIN_OP_SET_FEATURE_FLAG` / `ADMIN_OP_CLEAR_FEATURE_FLAG`.
     * Pass `0n` for `ADMIN_OP_TRANSFER_AUTHORITY`.
     */
    param: bigint;
    /**
     * Target pubkey for `ADMIN_OP_TRANSFER_AUTHORITY`.
     * Pass `PublicKey.default` for flag operations.
     */
    target: PublicKey;
}
/**
 * Parameters for `executeTimelockedOp` and `cancelTimelockedOp`.
 * Both instructions only require the mint to derive the config PDA.
 */
export interface TimelockOpMintParams {
    /** The stablecoin mint. */
    mint: PublicKey;
}
/**
 * Parameters for `setPythFeed`.
 */
export interface SetPythFeedParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * The expected Pyth price feed pubkey.
     * After setting, `cdp_borrow_stable` and `cdp_liquidate` will reject any
     * price-feed account that does not match this key (SSS-085 Fix 1).
     */
    feed: PublicKey;
}
/**
 * Decoded pending admin timelock operation, as read from `StablecoinConfig`.
 */
export interface PendingTimelockOp {
    /** Operation kind discriminant (see `ADMIN_OP_*` constants). */
    opKind: AdminOpKind;
    /** Flag bits or 0 depending on `opKind`. */
    param: bigint;
    /** Target pubkey for authority transfer, or default pubkey otherwise. */
    target: PublicKey;
    /** The on-chain slot at which this operation becomes executable. */
    matureSlot: bigint;
    /** Whether there is an active pending operation (opKind !== ADMIN_OP_NONE). */
    isPending: boolean;
}
/**
 * SDK module for SSS-085 Admin Timelock operations.
 *
 * Critical single-authority admin operations (authority transfer, feature-flag
 * changes) are protected by a mandatory on-chain delay (default ≈ 2 days).
 * This prevents a compromised key from instantly draining the protocol.
 *
 * **Lifecycle**
 * 1. Authority calls `proposeTimelockedOp` — stores op + mature slot on-chain.
 * 2. After `matureSlot` is reached, authority calls `executeTimelockedOp`.
 * 3. Authority may call `cancelTimelockedOp` at any time before execution.
 *
 * @example
 * ```ts
 * import { AdminTimelockModule, ADMIN_OP_TRANSFER_AUTHORITY } from './AdminTimelockModule';
 *
 * const timelock = new AdminTimelockModule(provider, program);
 *
 * // Propose transferring authority to a new key (will mature ~2 days later)
 * await timelock.proposeTimelockedOp({
 *   mint,
 *   opKind: ADMIN_OP_TRANSFER_AUTHORITY,
 *   param: 0n,
 *   target: newAuthority,
 * });
 *
 * // Later, once the timelock matures
 * await timelock.executeTimelockedOp({ mint });
 * ```
 */
export declare class AdminTimelockModule {
    private readonly provider;
    private readonly program;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    constructor(provider: AnchorProvider, program: any);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Propose a timelocked admin operation.
     *
     * Overwrites any existing pending operation (only one pending op at a time).
     * The operation will mature after `config.admin_timelock_delay` slots
     * (default: {@link DEFAULT_ADMIN_TIMELOCK_DELAY}).
     *
     * @returns Transaction signature.
     * @throws {SSSError} If `opKind` is `ADMIN_OP_NONE` (0) — a no-op proposal
     *   locks out all admin operations for ~2 days without doing anything useful.
     * @throws If `opKind` is not one of the three valid operation kinds.
     */
    proposeTimelockedOp(params: ProposeTimelockOpParams): Promise<TransactionSignature>;
    /**
     * @deprecated Use {@link proposeTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    proposeTimelockOp(params: ProposeTimelockOpParams): Promise<TransactionSignature>;
    /**
     * Execute the pending timelocked admin operation.
     *
     * Requires that `clock.slot >= config.admin_op_mature_slot`.
     * Clears the pending operation on success.
     *
     * @returns Transaction signature.
     * @throws `TimelockNotMature` if the delay has not elapsed.
     * @throws `NoTimelockPending` if no operation is pending.
     */
    executeTimelockedOp(params: TimelockOpMintParams): Promise<TransactionSignature>;
    /**
     * @deprecated Use {@link executeTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    executeTimelockOp(params: TimelockOpMintParams): Promise<TransactionSignature>;
    /**
     * Cancel the pending timelocked admin operation.
     * Safe to call at any time before execution.
     *
     * @returns Transaction signature.
     * @throws `NoTimelockPending` if no operation is pending.
     */
    cancelTimelockedOp(params: TimelockOpMintParams): Promise<TransactionSignature>;
    /**
     * @deprecated Use {@link cancelTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    cancelTimelockOp(params: TimelockOpMintParams): Promise<TransactionSignature>;
    /**
     * Register the expected Pyth price feed for an SSS-3 stablecoin (SSS-085 Fix 1).
     *
     * After setting, `cdp_borrow_stable` and `cdp_liquidate` will reject any
     * price-feed account that does not match `feed`, blocking price-feed
     * substitution attacks.
     *
     * @returns Transaction signature.
     */
    setPythFeed(params: SetPythFeedParams): Promise<TransactionSignature>;
    /**
     * Read the pending timelock operation from an already-fetched config account.
     *
     * @param config — Decoded `StablecoinConfig` account data.
     * @returns A structured {@link PendingTimelockOp}.
     *
     * @example
     * ```ts
     * const config = await program.account.stablecoinConfig.fetch(configPda);
     * const pending = timelock.decodePendingOp(config);
     * if (pending.isPending) {
     *   console.log('matures at slot', pending.matureSlot);
     * }
     * ```
     */
    decodePendingOp(config: any): PendingTimelockOp;
}
//# sourceMappingURL=AdminTimelockModule.d.ts.map