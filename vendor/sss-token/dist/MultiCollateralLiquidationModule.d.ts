/**
 * SSS-101: MultiCollateralLiquidationModule
 *
 * TypeScript SDK for the multi-collateral liquidation engine (SSS-100).
 *
 * When SSS-100 anchor is merged, the on-chain `cdp_liquidate` instruction gains:
 *   - `collateral_mint` param — liquidator specifies which collateral to seize
 *   - `partial_amount` param — liquidator may repay only enough debt to restore health
 *   - `CollateralLiquidated` event emitted with collateral_mint field
 *
 * Until SSS-100 IDL is live this module exposes:
 *   - PDA helpers and type definitions
 *   - `calcLiquidationAmount`  — pure math helper (no RPC)
 *   - `fetchLiquidatableCDPs`  — scans on-chain positions and returns liquidatable ones
 *   - `liquidate`              — wraps the new cdp_liquidate instruction
 *
 * @module MultiCollateralLiquidationModule
 */
import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider, Program } from '@coral-xyz/anchor';
export declare const CDP_POSITION_SEED: Buffer<ArrayBuffer>;
export declare const COLLATERAL_VAULT_SEED: Buffer<ArrayBuffer>;
export declare const COLLATERAL_CONFIG_SEED: Buffer<ArrayBuffer>;
export declare const STABLECOIN_CONFIG_SEED: Buffer<ArrayBuffer>;
/** Liquidation threshold: 12 000 bps = 120% */
export declare const LIQUIDATION_THRESHOLD_BPS = 12000;
/** Default liquidation bonus if no CollateralConfig is set: 500 bps = 5% */
export declare const DEFAULT_LIQUIDATION_BONUS_BPS = 500;
/** BPS denominator */
export declare const BPS_DENOMINATOR = 10000;
/**
 * Represents a CDP position that is eligible for liquidation.
 */
export interface LiquidatableCDP {
    /** On-chain CDP position PDA */
    cdpPositionPda: PublicKey;
    /** Owner wallet of the undercollateralised position */
    owner: PublicKey;
    /** SSS-3 stablecoin mint */
    sssMint: PublicKey;
    /** Collateral mint locked in this position */
    collateralMint: PublicKey;
    /** Outstanding debt in SSS base units */
    debtAmount: bigint;
    /** Accrued stability fees in SSS base units */
    accruedFees: bigint;
    /** Total debt incl. fees */
    totalDebt: bigint;
    /** Deposited collateral in collateral native units */
    collateralDeposited: bigint;
    /** USD price of 1 collateral native unit (6 decimals assumed) */
    collateralPriceUsd: number;
    /** Current collateral-to-debt ratio in basis points */
    currentRatioBps: number;
    /** Whether this position is liquidatable (ratioBps < liquidationThresholdBps) */
    isLiquidatable: boolean;
    /**
     * Maximum collateral that could be seized while restoring the position
     * to min-collateral ratio (partial liquidation amount).
     */
    maxPartialCollateral: bigint;
}
/**
 * Parameters for `liquidate`.
 */
export interface LiquidateParams {
    /** SSS-3 stablecoin mint */
    sssMint: PublicKey;
    /** Owner of the position being liquidated */
    cdpOwner: PublicKey;
    /** Collateral mint the liquidator wants to seize */
    collateralMint: PublicKey;
    /** Pyth price feed account for the collateral mint */
    pythPriceFeed: PublicKey;
    /** Minimum collateral tokens the liquidator expects to receive (slippage guard). 0 = disabled. */
    minCollateralAmount: bigint;
    /**
     * SSS tokens to burn (SSS-100 cdp_liquidate_v2 `debt_to_repay` arg).
     * 0n = full liquidation (burns all outstanding debt).
     * >0n = partial liquidation (burns exactly this amount; position must be healthy after).
     * Defaults to 0n (full liquidation).
     */
    debtToRepay?: bigint;
    /** Whether the collateral mint uses Token-2022 (default: false = Token). */
    collateralIsToken2022?: boolean;
    /** Liquidator's SSS ATA (defaults to derived ATA). */
    liquidatorSssAccount?: PublicKey;
    /** Liquidator's collateral ATA (defaults to derived ATA). */
    liquidatorCollateralAccount?: PublicKey;
}
/**
 * Parameters for `calcLiquidationAmount`.
 * All BPS values are in basis points (10_000 = 100%).
 */
export interface CalcLiquidationParams {
    /** Total outstanding debt including fees (in SSS base units, 6 decimals) */
    totalDebtUnits: bigint;
    /** Deposited collateral in collateral native units */
    collateralUnits: bigint;
    /** USD price per collateral native unit (multiply by units → USD, 6 decimals assumed) */
    collateralPriceUsd: number;
    /** Collateral decimals (default 6) */
    collateralDecimals?: number;
    /** SSS token decimals (default 6) */
    sssDecimals?: number;
    /** Liquidation bonus in basis points (default DEFAULT_LIQUIDATION_BONUS_BPS) */
    liquidationBonusBps?: number;
}
/**
 * Typed representation of the on-chain `CollateralLiquidated` event (SSS-100).
 *
 * Emitted by `cdp_liquidate_v2` on every successful liquidation.
 * Field names mirror the Anchor event struct in `events.rs`.
 */
export interface CollateralLiquidatedEvent {
    /** SSS stablecoin mint */
    mint: PublicKey;
    /** Collateral mint that was seized */
    collateralMint: PublicKey;
    /** CDP owner whose position was (partially) liquidated */
    cdpOwner: PublicKey;
    /** Liquidator who initiated the liquidation */
    liquidator: PublicKey;
    /** Amount of SSS debt burned */
    debtBurned: bigint;
    /** Amount of collateral transferred to the liquidator */
    collateralSeized: bigint;
    /** Collateral ratio before liquidation (basis points) */
    ratioBeforeBps: bigint;
    /** Whether this was a partial liquidation */
    partial: boolean;
    /** Liquidation bonus applied (basis points) */
    bonusBps: number;
}
/**
 * Result of `calcLiquidationAmount`.
 */
export interface LiquidationAmountResult {
    /** Amount of SSS tokens to burn for a full liquidation */
    fullDebtToBurn: bigint;
    /** Collateral seized in a full liquidation (before bonus) */
    fullCollateralSeized: bigint;
    /** Bonus collateral the liquidator receives on top */
    liquidationBonus: bigint;
    /** Total collateral transferred to liquidator (seized + bonus) */
    totalCollateralToLiquidator: bigint;
    /**
     * Debt amount to burn for a *partial* liquidation that restores the position
     * to exactly the minimum collateral ratio.
     * 0n when the position is already healthy.
     */
    partialDebtToBurn: bigint;
    /**
     * Collateral seized in the partial path.
     */
    partialCollateralSeized: bigint;
}
/**
 * Derive the CDP position PDA.
 *
 * Seeds: ["cdp-position", sssMint, owner]
 */
export declare function deriveCdpPositionPda(sssMint: PublicKey, owner: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Derive the CollateralVault PDA.
 *
 * Seeds: ["cdp-collateral-vault", sssMint, owner, collateralMint]
 */
export declare function deriveCollateralVaultPda(sssMint: PublicKey, owner: PublicKey, collateralMint: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Derive the CollateralConfig PDA.
 *
 * Seeds: ["collateral-config", sssMint, collateralMint]
 */
export declare function deriveCollateralConfigPda(sssMint: PublicKey, collateralMint: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Derive the StablecoinConfig PDA.
 *
 * Seeds: ["stablecoin-config", sssMint]
 */
export declare function deriveStablecoinConfigPda(sssMint: PublicKey, programId: PublicKey): [PublicKey, number];
/**
 * Calculate liquidation amounts for a given CDP position.
 *
 * This is a pure utility — it does NOT call the network.
 * Use it to simulate how much to pass as `minCollateralAmount` or `partialDebtAmount`.
 *
 * @example
 * ```ts
 * const result = calcLiquidationAmount({
 *   totalDebtUnits: 1_000_000n,    // 1 SSS (6 decimals)
 *   collateralUnits: 1_500_000n,   // 1.5 SOL (6 decimals)
 *   collateralPriceUsd: 100.0,     // $100 per SOL
 *   liquidationBonusBps: 500,       // 5%
 * });
 * // result.fullDebtToBurn === 1_000_000n
 * // result.totalCollateralToLiquidator === some bigint
 * ```
 */
export declare function calcLiquidationAmount(params: CalcLiquidationParams): LiquidationAmountResult;
/**
 * MultiCollateralLiquidationModule — SDK wrapper for SSS-100.
 *
 * Requires a loaded `Program` instance from `@coral-xyz/anchor` and
 * an `AnchorProvider` with a signer wallet.
 *
 * @example
 * ```ts
 * import { MultiCollateralLiquidationModule } from './MultiCollateralLiquidationModule';
 * import { Program, AnchorProvider } from '@coral-xyz/anchor';
 *
 * const mod = new MultiCollateralLiquidationModule(program, provider);
 * const liquidatable = await mod.fetchLiquidatableCDPs(sssMint, priceFeedMap);
 * for (const cdp of liquidatable) {
 *   const sig = await mod.liquidate({
 *     sssMint,
 *     cdpOwner: cdp.owner,
 *     collateralMint: cdp.collateralMint,
 *     pythPriceFeed: priceFeedMap[cdp.collateralMint.toBase58()],
 *     minCollateralAmount: 0n,
 *   });
 * }
 * ```
 */
export declare class MultiCollateralLiquidationModule {
    private readonly program;
    private readonly provider;
    constructor(program: Program<any>, provider: AnchorProvider);
    /** The on-chain program ID for PDA derivation. */
    get programId(): PublicKey;
    cdpPositionPda(sssMint: PublicKey, owner: PublicKey): PublicKey;
    collateralVaultPda(sssMint: PublicKey, owner: PublicKey, collateralMint: PublicKey): PublicKey;
    collateralConfigPda(sssMint: PublicKey, collateralMint: PublicKey): PublicKey;
    /**
     * Fetch all CDP positions for a given SSS-3 mint and return those that are
     * below the liquidation threshold.
     *
     * `priceFeedMap` — a map from collateral mint base58 → current USD price.
     * In production this would be populated from Pyth Hermes or a cached feed.
     *
     * @param sssMint   The SSS-3 stablecoin mint.
     * @param priceFeedMap  Map of collateralMint.toBase58() → USD price per native unit.
     * @returns Array of `LiquidatableCDP`, sorted by health (worst first).
     */
    fetchLiquidatableCDPs(sssMint: PublicKey, priceFeedMap: Record<string, number>): Promise<LiquidatableCDP[]>;
    /**
     * Execute liquidation of an undercollateralised CDP position.
     *
     * Wraps the on-chain `cdp_liquidate_v2` instruction (SSS-100).
     *
     * @param params  See `LiquidateParams`.
     * @returns Transaction signature.
     */
    liquidate(params: LiquidateParams): Promise<TransactionSignature>;
    /**
     * Parse a `CollateralLiquidated` event from an Anchor program event listener
     * or `getParsedTransaction` log output.
     *
     * Usage with Anchor event listener:
     * ```ts
     * program.addEventListener('CollateralLiquidated', (raw) => {
     *   const evt = mod.parseCollateralLiquidatedEvent(raw);
     *   console.log('liquidated', evt.cdpOwner.toBase58(), 'debtBurned', evt.debtBurned);
     * });
     * ```
     *
     * @param raw   The raw event object emitted by the Anchor listener.
     * @returns     A strongly-typed `CollateralLiquidatedEvent`.
     */
    parseCollateralLiquidatedEvent(raw: any): CollateralLiquidatedEvent;
    /** Pure math helper — does not call the network. */
    calcLiquidationAmount: typeof calcLiquidationAmount;
}
//# sourceMappingURL=MultiCollateralLiquidationModule.d.ts.map