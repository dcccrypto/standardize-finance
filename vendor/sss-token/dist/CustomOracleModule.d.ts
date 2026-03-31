import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Parameters for `initCustomPriceFeed`.
 */
export interface InitCustomPriceFeedParams {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
}
/**
 * Parameters for `updateCustomPrice`.
 */
export interface UpdateCustomPriceParams {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /**
     * The new price value (raw integer, sign-aware).
     * Combined with `expo`, the actual price is `price * 10^expo`.
     */
    price: bigint | number;
    /**
     * Price exponent (e.g. -8 means price is denominated in 1e-8 units).
     */
    expo: number;
    /** Confidence interval around the price (same units as `price`). */
    conf: bigint | number;
}
/**
 * Parameters for `setOracleConfig`.
 */
export interface SetOracleConfigParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * Oracle type:
     *   - `0` = Pyth
     *   - `1` = Switchboard
     *   - `2` = Custom
     */
    oracleType: number;
    /** The oracle feed pubkey (Pyth price account, Switchboard feed, or CustomPriceFeed PDA). */
    oracleFeed: PublicKey;
}
/**
 * CustomOracleModule — SDK client for the SSS custom oracle system (SSS-119).
 *
 * Wraps `init_custom_price_feed`, `update_custom_price`, and
 * `set_oracle_config` Anchor instructions.
 *
 * ## Workflow
 * 1. Authority calls `initCustomPriceFeed` to create the `CustomPriceFeed` PDA.
 * 2. Authority calls `setOracleConfig` to configure the stablecoin to use
 *    oracle type 2 (Custom) and point at the `CustomPriceFeed` PDA.
 * 3. Authority calls `updateCustomPrice` to publish new price data.
 *
 * @example
 * ```ts
 * import { CustomOracleModule } from '@sss/sdk';
 *
 * const oracle = new CustomOracleModule(provider, programId);
 *
 * // 1. Initialise feed
 * await oracle.initCustomPriceFeed({ mint });
 *
 * // 2. Set oracle config to custom (type=2)
 * const [feedPda] = oracle.getCustomPriceFeedPda(mint);
 * await oracle.setOracleConfig({ mint, oracleType: 2, oracleFeed: feedPda });
 *
 * // 3. Publish price
 * await oracle.updateCustomPrice({ mint, price: 100_000_000n, expo: -8, conf: 50_000n });
 * ```
 */
export declare class CustomOracleModule {
    private readonly provider;
    private readonly programId;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    static readonly CUSTOM_PRICE_FEED_SEED: Buffer<ArrayBuffer>;
    /**
     * @param provider   Anchor provider (wallet must be the stablecoin authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     *
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `CustomPriceFeed` PDA for the given mint.
     *
     * Seeds: `[b"custom-price-feed", sss_mint]`
     */
    getCustomPriceFeedPda(mint: PublicKey): [PublicKey, number];
    /**
     * Initialise the `CustomPriceFeed` PDA for the given stablecoin mint.
     *
     * Calls `init_custom_price_feed` on the SSS token program.
     * Authority-only. Preset-3 (oracle_type=2) stablecoins only.
     * Must be called before `updateCustomPrice` or CDP borrows with oracle_type=2.
     *
     * @param params  `{ mint }`
     * @returns       Transaction signature.
     */
    initCustomPriceFeed(params: InitCustomPriceFeedParams): Promise<TransactionSignature>;
    /**
     * Publish a new price to the `CustomPriceFeed` PDA.
     *
     * Calls `update_custom_price` on the SSS token program.
     * Authority-only. `price` must be > 0; `expo` is the price exponent (e.g. -8).
     *
     * @param params  `{ mint, price, expo, conf }`
     * @returns       Transaction signature.
     */
    updateCustomPrice(params: UpdateCustomPriceParams): Promise<TransactionSignature>;
    /**
     * Set the oracle type and feed address on a `StablecoinConfig`.
     *
     * Calls `set_oracle_config` on the SSS token program.
     * Authority-only. Requires timelock when `admin_timelock_delay > 0`.
     *
     * @param params  `{ mint, oracleType, oracleFeed }`
     * @returns       Transaction signature.
     */
    setOracleConfig(params: SetOracleConfigParams): Promise<TransactionSignature>;
    /**
     * Lazy-load + cache the Anchor program instance.
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=CustomOracleModule.d.ts.map