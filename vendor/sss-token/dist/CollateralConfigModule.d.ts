import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/** PDA seed for CollateralConfig accounts (SSS-098). */
export declare const COLLATERAL_CONFIG_SEED: Buffer<ArrayBuffer>;
/**
 * On-chain state of a `CollateralConfig` PDA (SSS-098).
 *
 * Each SSS-3 stablecoin may have one `CollateralConfig` per collateral mint.
 * The CDP module consults this PDA to enforce per-collateral risk parameters.
 */
export interface CollateralConfigAccount {
    /** The SSS-3 stablecoin mint this config belongs to. */
    sssMint: PublicKey;
    /** The collateral token mint. */
    collateralMint: PublicKey;
    /** When false, CDP deposits for this mint are rejected. */
    whitelisted: boolean;
    /** Maximum loan-to-value ratio in basis points (e.g. 7500 = 75%). */
    maxLtvBps: number;
    /** Collateral ratio below which a position becomes liquidatable. Must be > maxLtvBps. */
    liquidationThresholdBps: number;
    /** Extra collateral awarded to the liquidator, in basis points (max 5000 = 50%). */
    liquidationBonusBps: number;
    /** Maximum total deposited amount for this collateral (0n = unlimited). */
    maxDepositCap: bigint;
    /** Running total of collateral deposited through CDP (informational). */
    totalDeposited: bigint;
}
/**
 * Parameters for `registerCollateral`.
 */
export interface RegisterCollateralParams {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /** The collateral token mint to register. */
    collateralMint: PublicKey;
    /** Whether this collateral mint is immediately whitelisted for CDP deposits. */
    whitelisted: boolean;
    /**
     * Maximum loan-to-value in basis points (e.g. 7500 = 75%).
     * Must be < `liquidationThresholdBps`.
     */
    maxLtvBps: number;
    /**
     * Liquidation threshold in basis points.
     * Must be > `maxLtvBps`.
     */
    liquidationThresholdBps: number;
    /**
     * Bonus paid to liquidators in basis points (max 5000 = 50%).
     */
    liquidationBonusBps: number;
    /**
     * Maximum total deposit cap for this collateral (0n = unlimited).
     */
    maxDepositCap: bigint;
}
/**
 * Parameters for `updateCollateralConfig`.
 */
export interface UpdateCollateralConfigParams {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /** The collateral token mint to update. */
    collateralMint: PublicKey;
    /** Updated whitelist status. */
    whitelisted: boolean;
    /** Updated max LTV in basis points. */
    maxLtvBps: number;
    /** Updated liquidation threshold in basis points. */
    liquidationThresholdBps: number;
    /** Updated liquidation bonus in basis points. */
    liquidationBonusBps: number;
    /** Updated deposit cap (0n = unlimited). */
    maxDepositCap: bigint;
}
/**
 * CollateralConfigModule — SDK client for the SSS per-collateral configuration
 * feature (SSS-098).
 *
 * Manages `CollateralConfig` PDAs that encode per-collateral LTV, liquidation
 * threshold/bonus, and deposit cap.  The CDP module reads these on every
 * deposit to enforce risk parameters and whitelist restrictions.
 *
 * **Preset restriction**: Only SSS-3 (reserve-backed) stablecoins support
 * per-collateral configuration. The on-chain program enforces `config.preset == 3`.
 *
 * @example
 * ```ts
 * import { CollateralConfigModule } from '@sss/sdk';
 *
 * const cc = new CollateralConfigModule(provider, programId);
 * await cc.registerCollateral({
 *   mint: sssMint,
 *   collateralMint: usdcMint,
 *   whitelisted: true,
 *   maxLtvBps: 7500,
 *   liquidationThresholdBps: 8000,
 *   liquidationBonusBps: 500,
 *   maxDepositCap: 0n,           // unlimited
 * });
 *
 * const config = await cc.getCollateralConfig(sssMint, usdcMint);
 * console.log(config?.maxLtvBps); // 7500
 * ```
 */
export declare class CollateralConfigModule {
    readonly provider: AnchorProvider;
    readonly programId: PublicKey;
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     *
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `CollateralConfig` PDA for a given stablecoin + collateral mint pair.
     *
     * Seeds: `[b"collateral-config", sssMint, collateralMint]`
     */
    getCollateralConfigPda(sssMint: PublicKey, collateralMint: PublicKey): [PublicKey, number];
    /**
     * Register a new collateral mint for an SSS-3 stablecoin.
     *
     * Creates the `CollateralConfig` PDA on-chain. Caller must be the stablecoin
     * authority. Can only be called once per `(sssMint, collateralMint)` pair.
     *
     * @param params  Registration parameters including LTV and liquidation settings.
     * @returns       Transaction signature.
     */
    registerCollateral(params: RegisterCollateralParams): Promise<TransactionSignature>;
    /**
     * Update parameters on an existing `CollateralConfig` PDA.
     *
     * Caller must be the stablecoin authority. The collateral mint's
     * `CollateralConfig` PDA must already exist (use `registerCollateral` first).
     *
     * @param params  Updated risk parameters.
     * @returns       Transaction signature.
     */
    updateCollateralConfig(params: UpdateCollateralConfigParams): Promise<TransactionSignature>;
    /**
     * Fetch the `CollateralConfig` account for a given stablecoin + collateral mint pair.
     *
     * Returns `null` if the PDA has not been initialized.
     *
     * @param sssMint         The SSS-3 stablecoin mint.
     * @param collateralMint  The collateral token mint.
     * @returns               Decoded `CollateralConfigAccount` or `null`.
     */
    getCollateralConfig(sssMint: PublicKey, collateralMint: PublicKey): Promise<CollateralConfigAccount | null>;
    /**
     * Check whether a collateral mint is currently whitelisted for an SSS-3 stablecoin.
     *
     * Returns `false` if the `CollateralConfig` PDA does not exist.
     *
     * @param sssMint         The SSS-3 stablecoin mint.
     * @param collateralMint  The collateral token mint to check.
     * @returns               `true` if whitelisted.
     */
    isWhitelisted(sssMint: PublicKey, collateralMint: PublicKey): Promise<boolean>;
    /** @internal */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=CollateralConfigModule.d.ts.map