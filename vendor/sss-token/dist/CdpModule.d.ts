import { Connection, PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
export interface CollateralEntry {
    /** SPL token mint of this collateral type */
    mint: PublicKey;
    /** Amount deposited (in collateral token's native units) */
    deposited: bigint;
    /** CollateralVault PDA address */
    vaultPda: PublicKey;
    /** Token account that holds the collateral */
    vaultTokenAccount: PublicKey;
}
export interface CdpPosition {
    /** Wallet that owns this CDP */
    owner: PublicKey;
    /** All collateral entries for this user */
    collateral: CollateralEntry[];
    /** Total SSS tokens borrowed (outstanding debt), in SSS base units */
    debtUsdc: number;
    /**
     * Current collateral ratio as a percentage (e.g. 1.5 = 150%).
     * `Infinity` when debt is 0.
     */
    ratio: number;
    /**
     * Health factor: collateral_value_usd / (debt_usd * liquidation_threshold).
     * Values < 1 indicate the position is liquidatable.
     * `Infinity` when debt is 0.
     */
    healthFactor: number;
    /**
     * Estimated price (USD per collateral unit) at which the position would be
     * liquidated (first collateral entry used for simplicity).
     * `0` when no collateral or debt is 0.
     */
    liquidationPrice: number;
}
/**
 * Describes a collateral type accepted by the CDP system.
 * Returned by `fetchCollateralTypes`.
 */
export interface CollateralType {
    /** SPL token mint address for this collateral */
    mint: PublicKey;
    /** Number of active CollateralVault PDAs using this mint */
    activeVaults: number;
    /** Total collateral deposited across all vaults for this mint (native units) */
    totalDeposited: bigint;
    /** Current USD price per native unit, if a Pyth feed account was provided */
    usdPrice?: number;
    /** Pyth price feed account for this collateral type, if known */
    pythPriceFeed?: PublicKey;
}
export interface DepositCollateralParams {
    /** The SSS-3 stablecoin mint */
    sssMint: PublicKey;
    /** The collateral SPL token mint */
    collateralMint: PublicKey;
    /** Amount to deposit (in collateral token's native units) */
    amount: bigint;
    /** User's source token account for the collateral */
    userCollateralAccount: PublicKey;
    /** Token account owned by the collateral vault PDA that holds collateral */
    vaultTokenAccount: PublicKey;
    /** Token program for the collateral mint (defaults to TOKEN_PROGRAM_ID) */
    collateralTokenProgram?: PublicKey;
}
export interface BorrowStableParams {
    /** The SSS-3 stablecoin mint */
    sssMint: PublicKey;
    /** The collateral SPL token mint being borrowed against */
    collateralMint: PublicKey;
    /** Amount of SSS tokens to borrow (base units) */
    amount: bigint;
    /** User's SSS token account to receive minted stablecoins */
    userSssAccount: PublicKey;
    /** Pyth price feed account for collateral/USD */
    pythPriceFeed: PublicKey;
    /** Token program for the collateral mint */
    collateralTokenProgram?: PublicKey;
}
export interface RepayStableParams {
    /** The SSS-3 stablecoin mint */
    sssMint: PublicKey;
    /** The collateral SPL token mint */
    collateralMint: PublicKey;
    /** Amount of SSS tokens to repay (base units) */
    amount: bigint;
    /** User's SSS token account to burn from */
    userSssAccount: PublicKey;
    /** Token account owned by the vault PDA that receives released collateral */
    vaultTokenAccount: PublicKey;
    /** User's collateral token account to receive released collateral */
    userCollateralAccount: PublicKey;
    /** Token program for the collateral mint */
    collateralTokenProgram?: PublicKey;
}
/**
 * SDK module for the Direction 2 Multi-Collateral CDP system.
 *
 * Wraps the four on-chain CDP instructions:
 *  - `cdp_deposit_collateral`
 *  - `cdp_borrow_stable`
 *  - `cdp_repay_stable`
 *  - `cdp_liquidate` (via `getPosition` helper for off-chain monitoring)
 *
 * @example
 * ```ts
 * const cdp = new CdpModule(provider, sssMint);
 * await cdp.depositCollateral({ collateralMint, amount: 1_000_000n, ... });
 * await cdp.borrowStable({ collateralMint, amount: 500_000n, ... });
 * const pos = await cdp.getPosition(wallet.publicKey, connection);
 * ```
 */
export declare class CdpModule {
    private readonly provider;
    private readonly sssMint;
    private readonly programId;
    private _program;
    constructor(provider: AnchorProvider, sssMint: PublicKey, programId?: PublicKey);
    private _loadProgram;
    /**
     * Deposit SPL token collateral into the user's per-collateral vault.
     *
     * Creates the `CollateralVault` PDA on first deposit for this collateral type.
     * The `vaultTokenAccount` must already exist and be owned by the vault PDA.
     */
    depositCollateral(params: DepositCollateralParams): Promise<TransactionSignature>;
    /**
     * Borrow SSS-3 stablecoins against deposited collateral.
     *
     * Enforces ≥150% collateral ratio using a Pyth price feed.
     * Creates the `CdpPosition` PDA on first borrow.
     */
    borrowStable(params: BorrowStableParams): Promise<TransactionSignature>;
    /**
     * Repay SSS-3 stablecoin debt, burning tokens and releasing collateral
     * proportionally from the vault.
     */
    repayStable(params: RepayStableParams): Promise<TransactionSignature>;
    /**
     * Fetch the full CDP position for a wallet across all collateral types.
     *
     * Reads on-chain `CdpPosition` and all associated `CollateralVault` PDAs.
     * Health metrics are computed client-side; prices are NOT fetched here —
     * pass `collateralUsdPrices` (mint→price) to get accurate ratio/health.
     *
     * @param wallet        - The wallet to query
     * @param connection    - Solana connection
     * @param collateralMints  - List of collateral mints to check vaults for
     * @param collateralUsdPrices - Optional map of mint → USD price per base unit
     */
    getPosition(wallet: PublicKey, connection: Connection, collateralMints?: PublicKey[], collateralUsdPrices?: Map<string, number>): Promise<CdpPosition>;
    /**
     * Fetch a wallet's CDP position, reading live Pyth oracle prices for each
     * collateral type to compute accurate health metrics.
     *
     * Automatically discovers all collateral vaults for the wallet by scanning
     * on-chain `CollateralVault` PDAs. Pyth prices are fetched for each vault's
     * collateral mint when `pythFeeds` is supplied.
     *
     * @param wallet       - The wallet to query
     * @param connection   - Solana connection
     * @param pythFeeds    - Optional map of collateral mint → Pyth price feed PublicKey
     */
    fetchCdpPosition(wallet: PublicKey, connection: Connection, pythFeeds?: Map<string, PublicKey>): Promise<CdpPosition>;
    /**
     * Enumerate all distinct collateral types currently in use across all CDP
     * positions for this SSS mint, by scanning on-chain `CollateralVault` PDAs.
     *
     * Optionally fetches live Pyth prices for each collateral type.
     *
     * @param connection    - Solana connection
     * @param pythFeeds     - Optional map of collateral mint → Pyth price feed PublicKey
     */
    fetchCollateralTypes(connection: Connection, pythFeeds?: Map<string, PublicKey>): Promise<CollateralType[]>;
    /** Derive the CollateralVault PDA for a (user, collateral mint) pair. */
    getCollateralVaultPda(user: PublicKey, collateralMint: PublicKey): PublicKey;
    /** Derive the CdpPosition PDA for a user. */
    getCdpPositionPda(user: PublicKey): PublicKey;
}
//# sourceMappingURL=CdpModule.d.ts.map