/**
 * SSS-107: Security Hardening Client Wrappers
 *
 * Provides four safety guards based on SSS-085 P0 audit findings:
 *
 * 1. **SlippageGuard** — auto-compute `max_slippage_bps` from live Pyth market
 *    data before liquidation calls (prevents MEV sandwich / value loss).
 * 2. **PythFeedValidator** — validate feed pubkey against registered
 *    `expected_pyth_feed` before CDP deposit/withdrawal (blocks FINDING-006).
 * 3. **TimelockHelper** — track pending admin operations client-side; warn
 *    when timelock has not yet elapsed before execute (FINDING-011).
 * 4. **DaoDeduplicationGuard** — reject duplicate pubkeys before
 *    propose/vote calls (blocks quorum-bypass via repeated keys, FINDING-012).
 */
import { Connection, PublicKey } from '@solana/web3.js';
/**
 * Default slippage buffer applied on top of volatility estimate (bps).
 * E.g. if estimated 1-block vol is 80 bps, guard returns 80 + 50 = 130 bps.
 */
export declare const DEFAULT_SLIPPAGE_BUFFER_BPS = 50;
/**
 * Minimum acceptable `max_slippage_bps` floor (0.1 % = 10 bps).
 */
export declare const MIN_SLIPPAGE_BPS = 10;
/**
 * Maximum acceptable `max_slippage_bps` cap (10 % = 1 000 bps).
 * Values above this are almost certainly a configuration error.
 */
export declare const MAX_SLIPPAGE_BPS = 1000;
/**
 * Solana slot time approximation in milliseconds (~400 ms).
 */
export declare const SLOT_MS = 400;
/**
 * Raw Pyth price account data as returned by `parsePriceData`
 * (subset used by {@link SlippageGuard}).
 */
export interface PythPriceSnapshot {
    /** Current aggregate price (USD). */
    price: number;
    /**
     * 1-σ confidence interval around `price` (USD).
     * Used as a proxy for single-block price volatility.
     */
    confidence: number;
    /** Unix timestamp of this price update (seconds). */
    validSlot: number;
}
/**
 * Result returned by {@link SlippageGuard.computeSlippage}.
 */
export interface SlippageResult {
    /**
     * Recommended `max_slippage_bps` to pass to the on-chain instruction.
     * Clamped to [{@link MIN_SLIPPAGE_BPS}, {@link MAX_SLIPPAGE_BPS}].
     */
    maxSlippageBps: number;
    /**
     * Raw confidence-to-price ratio in basis points (before buffer).
     */
    confidenceBps: number;
    /**
     * The applied buffer in basis points ({@link DEFAULT_SLIPPAGE_BUFFER_BPS}
     * unless overridden).
     */
    bufferBps: number;
    /** The Pyth feed pubkey that was queried. */
    feed: PublicKey;
}
/**
 * Options for {@link SlippageGuard.computeSlippage}.
 */
export interface SlippageGuardOptions {
    /**
     * Extra basis points added to the confidence-derived estimate.
     * @default {@link DEFAULT_SLIPPAGE_BUFFER_BPS}
     */
    bufferBps?: number;
    /**
     * Override injected price snapshot (for testing without a live RPC call).
     * If provided, `connection` is not used.
     */
    priceSnapshot?: PythPriceSnapshot;
}
/**
 * Result of {@link PythFeedValidator.validate}.
 */
export interface FeedValidationResult {
    /** `true` when the feed is acceptable; `false` means the call should be aborted. */
    valid: boolean;
    /** The feed pubkey that was checked. */
    feed: PublicKey;
    /** The expected feed pubkey stored in `StablecoinConfig`. */
    expected: PublicKey;
    /** Human-readable reason for rejection (only set when `valid = false`). */
    reason?: string;
}
/**
 * Decoded Pyth feed info from on-chain `StablecoinConfig`.
 * (Only the fields needed by the validator.)
 */
export interface StablecoinConfigFeedInfo {
    /** The `expected_pyth_feed` field set by `set_pyth_feed`. Default: zero key. */
    expectedPythFeed: PublicKey;
}
/**
 * Describes a pending admin timelock operation (mirrors {@link PendingTimelockOp}).
 */
export interface TimelockState {
    /** The stablecoin mint whose config holds this op. */
    mint: PublicKey;
    /** Operation kind discriminant (0 = none). */
    opKind: number;
    /** Slot at which this op matures. 0n when no op is pending. */
    matureSlot: bigint;
    /** Whether there is an active pending operation. */
    isPending: boolean;
}
/**
 * Result of {@link TimelockHelper.checkReadyToExecute}.
 */
export interface TimelockReadinessResult {
    /** `true` when the operation is mature and safe to execute. */
    ready: boolean;
    /** Current slot (fetched from RPC when not overridden). */
    currentSlot: bigint;
    /** Slots remaining until maturity (0 when ready). */
    slotsRemaining: bigint;
    /**
     * Estimated wall-clock seconds remaining (approximate, assuming
     * {@link SLOT_MS} per slot).
     */
    secondsRemaining: number;
    /** Warning message when `ready = false`. */
    warning?: string;
}
/**
 * Result of {@link DaoDeduplicationGuard.validate}.
 */
export interface DeduplicationResult {
    /** `true` when no duplicates were found. */
    valid: boolean;
    /** All input pubkeys (stringified) that appeared more than once. */
    duplicates: string[];
    /** Human-readable warning (only set when `valid = false`). */
    reason?: string;
}
/**
 * Auto-compute `max_slippage_bps` from live Pyth price data before
 * liquidation calls.
 *
 * **Rationale (SSS-085 / FINDING-006 follow-up)**
 * Liquidation instructions that pass a hard-coded slippage value are
 * susceptible to MEV sandwich attacks when market volatility spikes.
 * This guard derives a data-driven slippage bound from the current
 * Pyth confidence interval (confidence / price * 10 000 bps) and adds
 * a configurable buffer.
 *
 * @example
 * ```ts
 * const guard = new SlippageGuard(connection);
 * const { maxSlippageBps } = await guard.computeSlippage(pythFeedPubkey);
 * await cdp.liquidate({ ..., maxSlippageBps });
 * ```
 */
export declare class SlippageGuard {
    private readonly connection;
    constructor(connection: Connection);
    /**
     * Fetch current Pyth price data and derive a safe `max_slippage_bps`.
     *
     * @param feed — Pyth price feed account pubkey.
     * @param opts — Optional overrides (buffer, injected snapshot).
     * @returns {@link SlippageResult}
     * @throws When the feed account cannot be fetched or price is unavailable.
     */
    computeSlippage(feed: PublicKey, opts?: SlippageGuardOptions): Promise<SlippageResult>;
    /**
     * Fetch a Pyth price snapshot from chain.
     * In production this decodes the raw Pyth v2 price account layout.
     * The implementation reads from the raw account and extracts
     * `price` and `conf` from the aggregate price struct.
     *
     * @internal
     */
    _fetchPythSnapshot(feed: PublicKey): Promise<PythPriceSnapshot>;
}
/**
 * Validate a Pyth feed pubkey against the registered `expected_pyth_feed`
 * on `StablecoinConfig` before CDP deposit or withdrawal.
 *
 * **Rationale (SSS-085 Fix 1 / FINDING-006)**
 * The on-chain program now rejects any price-feed account that doesn't
 * match `config.expected_pyth_feed`. This SDK guard mirrors that check
 * client-side so callers get a clear error before even sending the
 * transaction, preventing wasted fees and opaque on-chain errors.
 *
 * @example
 * ```ts
 * const validator = new PythFeedValidator(program);
 * const result = await validator.validate(mint, userSuppliedFeed);
 * if (!result.valid) throw new Error(result.reason);
 * ```
 */
export declare class PythFeedValidator {
    private readonly program;
    constructor(program: any);
    /**
     * Validate `feed` against `StablecoinConfig.expected_pyth_feed` for `mint`.
     *
     * If `expected_pyth_feed` is the zero pubkey (feed not yet registered),
     * validation passes with a warning so existing integrations are not broken.
     *
     * @param mint — The stablecoin mint pubkey.
     * @param feed — The feed pubkey the caller intends to pass to the instruction.
     * @returns {@link FeedValidationResult}
     */
    validate(mint: PublicKey, feed: PublicKey): Promise<FeedValidationResult>;
    /**
     * Synchronous variant that accepts a pre-fetched `expectedPythFeed`.
     * Prefer this when you've already loaded the config account.
     */
    validateSync(feed: PublicKey, expected: PublicKey): FeedValidationResult;
    /**
     * Fetch `StablecoinConfig` and extract feed info.
     * @internal
     */
    _fetchConfig(mint: PublicKey): Promise<StablecoinConfigFeedInfo>;
}
/**
 * Track pending admin timelock operations client-side and warn when
 * the delay has not yet elapsed before calling `executeTimelockOp`.
 *
 * **Rationale (SSS-085 Fix 2 / FINDING-011)**
 * The on-chain `execute_timelocked_op` instruction checks `clock.slot >=
 * admin_op_mature_slot` and reverts with `TimelockNotMature` if the delay
 * hasn't passed. Providing this helper SDK-side lets callers surface a
 * friendly warning (including time remaining) before even attempting the
 * transaction, improving UX and preventing wasted fees.
 *
 * @example
 * ```ts
 * const helper = new TimelockHelper(connection, program);
 * const state = await helper.getPendingOp(mint);
 * const { ready, warning } = await helper.checkReadyToExecute(state);
 * if (!ready) console.warn(warning);
 * ```
 */
export declare class TimelockHelper {
    private readonly connection;
    private readonly program;
    constructor(connection: Connection, program: any);
    /**
     * Fetch the pending timelock operation for `mint` from chain.
     * Returns a {@link TimelockState} with `isPending = false` when no op exists.
     */
    getPendingOp(mint: PublicKey): Promise<TimelockState>;
    /**
     * Check whether a pending timelock operation is mature (safe to execute).
     *
     * @param state — Timelock state from {@link getPendingOp}.
     * @param currentSlotOverride — Inject a current slot (for testing).
     * @returns {@link TimelockReadinessResult}
     */
    checkReadyToExecute(state: TimelockState, currentSlotOverride?: bigint): Promise<TimelockReadinessResult>;
    /**
     * Convenience: fetch pending op and check readiness in one call.
     */
    checkMint(mint: PublicKey, currentSlotOverride?: bigint): Promise<TimelockReadinessResult>;
}
/**
 * Reject duplicate pubkeys before DAO `propose` / `vote` calls.
 *
 * **Rationale (SSS-085 Fix 3 / FINDING-012)**
 * The on-chain `init_dao_committee` instruction performs an O(n²) pairwise
 * deduplication check and reverts with `DuplicateMember` on duplicates.
 * This guard mirrors the same check client-side, providing a clear error
 * message (including which keys are duplicated) before sending the tx.
 *
 * Also useful for validating `vote` participant lists and any other
 * multi-pubkey operations where duplicates could affect quorum semantics.
 *
 * @example
 * ```ts
 * const guard = new DaoDeduplicationGuard();
 * const result = guard.validate(members);
 * if (!result.valid) throw new Error(result.reason);
 * ```
 */
export declare class DaoDeduplicationGuard {
    /**
     * Check `keys` for any repeated pubkeys.
     *
     * Uses base-58 string equality (same semantic as the on-chain check).
     *
     * @param keys — List of pubkeys to check (e.g. committee members, voters).
     * @returns {@link DeduplicationResult}
     */
    validate(keys: PublicKey[]): DeduplicationResult;
    /**
     * Convenience: throw if duplicates are found.
     * @throws {Error} with a descriptive message on any duplicate.
     */
    assertNoDuplicates(keys: PublicKey[]): void;
}
//# sourceMappingURL=SecurityHardeningModule.d.ts.map