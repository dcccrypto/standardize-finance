import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Default maximum Pyth price age in seconds (matches on-chain DEFAULT_MAX_PRICE_AGE_SECS).
 * Used by `cdp_borrow_stable` and `cdp_liquidate` when `max_oracle_age_secs` is 0.
 */
export declare const DEFAULT_MAX_ORACLE_AGE_SECS = 60;
/**
 * Alias for {@link DEFAULT_MAX_ORACLE_AGE_SECS} — SSS-094 canonical export name.
 */
export declare const MAX_ORACLE_AGE_SECONDS = 60;
/**
 * Recommended mainnet `max_oracle_conf_bps` value (1%).
 * Prices whose confidence interval exceeds 1% of price are rejected.
 */
export declare const RECOMMENDED_MAX_ORACLE_CONF_BPS = 100;
/**
 * Parameters for {@link OracleParamsModule.setOracleParams}.
 */
export interface SetOracleParamsArgs {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /**
     * Maximum seconds a Pyth price update can be old.
     * 0 = use the on-chain default (60 s).
     *
     * Recommended mainnet value: 60.
     */
    maxAgeSecs: number;
    /**
     * Maximum acceptable confidence-to-price ratio in basis points.
     * E.g. 100 = 1%. 0 = confidence check disabled.
     *
     * Recommended mainnet value: 100 (1%).
     */
    maxConfBps: number;
}
/**
 * Live oracle parameter configuration stored in {@link StablecoinConfig}.
 */
export interface OracleParams {
    /**
     * Maximum allowed Pyth price age in seconds.
     * 0 means the on-chain default (60 s) is used.
     */
    maxAgeSecs: number;
    /**
     * Maximum confidence-to-price ratio in basis points.
     * 0 means the confidence check is disabled.
     */
    maxConfBps: number;
}
/** Alias for {@link OracleParams} — SSS-094 canonical type name. */
export type OracleParamsConfig = OracleParams;
/** Result returned by {@link OracleParamsModule.validateOracleFeed}. */
export interface OracleFeedValidation {
    /** Whether the feed passes all configured checks. */
    valid: boolean;
    /** Human-readable reason if `valid` is false. */
    reason?: string;
}
/**
 * OracleParamsModule — SDK client for SSS-090 oracle safety parameters.
 *
 * Wraps the `set_oracle_params` Anchor instruction that lets the stablecoin
 * authority configure Pyth staleness and confidence-interval thresholds used
 * by `cdp_borrow_stable` and `cdp_liquidate`.
 *
 * On-chain semantics:
 * - `max_oracle_age_secs`: rejects prices older than this many seconds.
 *   0 falls back to the hardcoded default of 60 s.
 * - `max_oracle_conf_bps`: rejects prices where conf/price (in bps) exceeds
 *   this value. 0 disables the confidence check entirely.
 *
 * @example
 * ```ts
 * import { OracleParamsModule, RECOMMENDED_MAX_ORACLE_CONF_BPS } from '@sss/sdk';
 *
 * const op = new OracleParamsModule(provider, programId);
 *
 * // Configure tight oracle safety for mainnet
 * await op.setOracleParams({
 *   mint,
 *   maxAgeSecs: 60,
 *   maxConfBps: RECOMMENDED_MAX_ORACLE_CONF_BPS, // 1%
 * });
 *
 * // Read current settings
 * const params = await op.getOracleParams(mint);
 * console.log(params); // { maxAgeSecs: 60, maxConfBps: 100 }
 *
 * // Disable confidence check (e.g. on devnet with mock feeds)
 * await op.setOracleParams({ mint, maxAgeSecs: 300, maxConfBps: 0 });
 * ```
 */
export declare class OracleParamsModule {
    private readonly provider;
    private readonly programId;
    constructor(provider: AnchorProvider, programId: PublicKey);
    private configPda;
    /**
     * Configure oracle staleness and confidence parameters for a CDP stablecoin.
     *
     * Only the stablecoin `authority` may call this. The instruction modifies
     * `StablecoinConfig.max_oracle_age_secs` and `StablecoinConfig.max_oracle_conf_bps`
     * atomically on-chain.
     *
     * @param args.mint       - The SSS-3 stablecoin mint.
     * @param args.maxAgeSecs - Max Pyth price age in seconds (0 = on-chain default).
     * @param args.maxConfBps - Max confidence/price ratio in bps (0 = disabled).
     * @returns Transaction signature.
     */
    setOracleParams(args: SetOracleParamsArgs): Promise<TransactionSignature>;
    /**
     * Fetch oracle parameters stored in `StablecoinConfig`.
     *
     * Reads the raw account data and deserialises
     * `max_oracle_age_secs` (u32) and `max_oracle_conf_bps` (u16)
     * from the known byte offsets.
     *
     * @param mint - The stablecoin mint whose config to read.
     * @returns {@link OracleParams} with the current settings.
     */
    getOracleParams(mint: PublicKey): Promise<OracleParams>;
    /**
     * Alias for {@link getOracleParams} — SSS-094 canonical method name.
     *
     * @param mint - The stablecoin mint whose config to read.
     * @returns {@link OracleParamsConfig} with the current settings.
     */
    fetchOracleParams(mint: PublicKey): Promise<OracleParamsConfig>;
    /**
     * Validate a candidate Pyth price feed against the configured oracle params.
     *
     * Checks:
     * 1. Staleness — `priceAgeSeconds` must not exceed `effectiveMaxAgeSecs`.
     * 2. Confidence — when `maxConfBps > 0`, `confBps` must not exceed it.
     *
     * @param mint           - The stablecoin mint whose config provides thresholds.
     * @param priceAgeSeconds - How many seconds old the current price is.
     * @param confBps         - Confidence interval expressed as basis points of price
     *                          (conf / price * 10_000). Pass 0 to skip confidence check.
     * @returns {@link OracleFeedValidation} indicating pass/fail with reason.
     */
    validateOracleFeed(mint: PublicKey, priceAgeSeconds: number, confBps: number): Promise<OracleFeedValidation>;
    /**
     * Returns `true` when the confidence-interval check is enabled
     * (`max_oracle_conf_bps > 0`).
     */
    isConfidenceCheckEnabled(mint: PublicKey): Promise<boolean>;
    /**
     * Returns the effective max oracle age in seconds.
     * Resolves the on-chain default (60 s) when `max_oracle_age_secs` is 0.
     */
    effectiveMaxAgeSecs(mint: PublicKey): Promise<number>;
}
//# sourceMappingURL=OracleParamsModule.d.ts.map