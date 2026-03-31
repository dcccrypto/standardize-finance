import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Bit flag for the yield-bearing collateral feature (bit 3 = 0x08).
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, the CDP module
 * accepts whitelisted yield-bearing tokens (e.g., stSOL, mSOL) as collateral.
 *
 * Matches `FLAG_YIELD_COLLATERAL` in the Anchor program (bit 3 = 0x08) per
 * `programs/sss-token/src/state.rs`.
 *
 * Only valid for SSS-3 (reserve-backed) stablecoins.
 *
 * @example
 * ```ts
 * import { YieldCollateralModule, FLAG_YIELD_COLLATERAL } from '@sss/sdk';
 *
 * const yc = new YieldCollateralModule(provider, programId);
 * await yc.initYieldCollateral({ mint, initialMints: [stSOLMint] });
 * const active = await yc.isActive(mint);
 * const whitelist = await yc.getWhitelistedMints(mint);
 * ```
 */
export declare const FLAG_YIELD_COLLATERAL: bigint;
/**
 * Parameters for `initYieldCollateral`.
 */
export interface InitYieldCollateralParams {
    /** The SSS-3 stablecoin mint to enable yield collateral for. */
    mint: PublicKey;
    /**
     * Optional initial whitelist of yield-bearing token mints.
     * Max 10 entries (enforced on-chain). Defaults to empty.
     */
    initialMints?: PublicKey[];
}
/**
 * Parameters for `addCollateralMint`.
 */
export interface AddYieldCollateralMintParams {
    /** The stablecoin mint whose YieldCollateralConfig to update. */
    mint: PublicKey;
    /** The yield-bearing collateral token mint to whitelist. */
    collateralMint: PublicKey;
}
/**
 * Parameters for `removeCollateralMint`.
 */
export interface RemoveYieldCollateralMintParams {
    /** The stablecoin mint whose YieldCollateralConfig to update. */
    mint: PublicKey;
    /** The yield-bearing collateral token mint to remove from the whitelist. */
    collateralMint: PublicKey;
}
/**
 * YieldCollateralModule — SDK client for the SSS yield-bearing collateral
 * feature (SSS-070).
 *
 * Manages the `YieldCollateralConfig` PDA, which holds a whitelist of
 * yield-bearing token mints (e.g., stSOL, mSOL) accepted as CDP collateral.
 * Wraps `init_yield_collateral`, `add_yield_collateral_mint`, and
 * `remove_yield_collateral_mint` Anchor instructions.
 *
 * **Preset restriction**: Only SSS-3 (reserve-backed) stablecoins can enable
 * this feature. The on-chain program enforces `config.preset == 3`.
 *
 * @example
 * ```ts
 * import { YieldCollateralModule } from '@sss/sdk';
 *
 * const yc = new YieldCollateralModule(provider, programId);
 *
 * // Initialize with stSOL whitelisted
 * await yc.initYieldCollateral({ mint, initialMints: [stSOLMint] });
 *
 * // Add mSOL later
 * await yc.addCollateralMint({ mint, collateralMint: mSOLMint });
 *
 * // Remove stSOL
 * await yc.removeCollateralMint({ mint, collateralMint: stSOLMint });
 *
 * // Check whitelist
 * const whitelist = await yc.getWhitelistedMints(mint);
 * ```
 */
export declare class YieldCollateralModule {
    private readonly provider;
    private readonly programId;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    static readonly YIELD_COLLATERAL_SEED: Buffer<ArrayBuffer>;
    /**
     * @param provider   Anchor provider (wallet must be the admin authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `YieldCollateralConfig` PDA for the given mint.
     *
     * This is initialized by `initYieldCollateral` and stores the whitelist.
     */
    getYieldCollateralConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Initialize yield-bearing collateral support for an SSS-3 mint.
     *
     * Creates the `YieldCollateralConfig` PDA and atomically sets
     * `FLAG_YIELD_COLLATERAL` on the `StablecoinConfig`. One-time operation
     * per stablecoin.
     *
     * @param params  `{ mint, initialMints? }` — mint and optional initial whitelist.
     * @returns       Transaction signature.
     * @throws        If mint is not SSS-3 preset or the authority is not admin.
     */
    initYieldCollateral(params: InitYieldCollateralParams): Promise<TransactionSignature>;
    /**
     * Add a yield-bearing token mint to the collateral whitelist.
     *
     * @param params  `{ mint, collateralMint }` — stablecoin mint and collateral mint to add.
     * @returns       Transaction signature.
     * @throws        If whitelist is full (max 10) or authority is not admin.
     */
    addCollateralMint(params: AddYieldCollateralMintParams): Promise<TransactionSignature>;
    /**
     * Remove a yield-bearing token mint from the collateral whitelist.
     *
     * @param params  `{ mint, collateralMint }` — stablecoin mint and collateral mint to remove.
     * @returns       Transaction signature.
     * @throws        If the collateral mint is not in the whitelist.
     */
    removeCollateralMint(params: RemoveYieldCollateralMintParams): Promise<TransactionSignature>;
    /**
     * Check whether yield-bearing collateral is currently active for the given mint.
     *
     * Reads `StablecoinConfig.feature_flags` from raw on-chain account data.
     *
     * @param mint  The stablecoin mint to inspect.
     * @returns     `true` if FLAG_YIELD_COLLATERAL (bit 3) is set.
     */
    isActive(mint: PublicKey): Promise<boolean>;
    /**
     * Fetch the current whitelist of yield-bearing collateral mints.
     *
     * Uses the Anchor program's account fetcher to decode `YieldCollateralConfig`.
     *
     * @param mint  The stablecoin mint to fetch the whitelist for.
     * @returns     Array of whitelisted collateral `PublicKey`s (empty if not initialized).
     */
    getWhitelistedMints(mint: PublicKey): Promise<PublicKey[]>;
    /**
     * Parse `feature_flags` (u64 LE) from raw `StablecoinConfig` account data.
     *
     * Layout:
     * ```
     * [0..8]    discriminator
     * [8..168]  5 × Pubkey (32 bytes each)
     * [168..169] preset (u8)
     * [169..177] feature_flags (u64 LE)
     * ```
     * @internal
     */
    private _readFeatureFlags;
    /**
     * Lazy-load + cache the Anchor program instance.
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=YieldCollateralModule.d.ts.map