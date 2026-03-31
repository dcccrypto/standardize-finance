import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Maximum backstop draw as a percentage of net supply, in basis points.
 * Matches `max_backstop_bps` upper bound enforced on-chain.
 */
export declare const MAX_BACKSTOP_BPS = 10000;
/**
 * Parameters for {@link BadDebtBackstopModule.setBackstopParams}.
 */
export interface SetBackstopParamsArgs {
    /** The SSS-3 stablecoin mint (preset 3 only). */
    mint: PublicKey;
    /**
     * Insurance fund token account pubkey.
     * Pass `PublicKey.default()` to disable the backstop.
     */
    insuranceFundPubkey: PublicKey;
    /**
     * Maximum backstop draw in basis points of net supply (0 = unlimited).
     * E.g. 500 = draw at most 5% of net supply.  Must be ≤ 10_000.
     */
    maxBackstopBps: number;
}
/**
 * Parameters for {@link BadDebtBackstopModule.triggerBackstop}.
 */
export interface TriggerBackstopArgs {
    /** The SSS-3 stablecoin mint (preset 3 only). */
    mint: PublicKey;
    /**
     * The CDP owner whose position generated the bad debt.
     * Used to derive the CdpPosition and CollateralVault PDAs on-chain.
     */
    cdpOwner: PublicKey;
    /**
     * Oracle price feed account — Pyth, Switchboard, or custom feed registered
     * in StablecoinConfig.  The on-chain handler validates this against config.
     */
    oraclePriceFeed: PublicKey;
    /** Insurance fund token account (source of backstop collateral). */
    insuranceFund: PublicKey;
    /** Reserve vault token account (destination for backstop collateral). */
    reserveVault: PublicKey;
    /** The collateral token mint (e.g. USDC). */
    collateralMint: PublicKey;
    /** Insurance fund authority — signs to allow SPL token transfer. */
    insuranceFundAuthority: PublicKey;
    /** Token program for the collateral (usually TOKEN_PROGRAM_ID or TOKEN_2022_PROGRAM_ID). */
    collateralTokenProgram: PublicKey;
}
/**
 * Backstop configuration read from `StablecoinConfig`.
 */
export interface BackstopConfig {
    /** Insurance fund vault pubkey; PublicKey.default() when disabled. */
    insuranceFundPubkey: PublicKey;
    /**
     * Maximum draw in bps of net supply.
     * 0 = unlimited.
     */
    maxBackstopBps: number;
    /** True when a valid insurance fund is configured. */
    enabled: boolean;
}
/**
 * Parameters for {@link BadDebtBackstopModule.contributeToBackstop}.
 */
export interface ContributeToBackstopArgs {
    /** Insurance fund token account (destination — the configured backstop vault). */
    insuranceFund: PublicKey;
    /** Contributor's source token account. */
    sourceTokenAccount: PublicKey;
    /** Contributor's wallet/signer public key. */
    contributor: PublicKey;
    /** The collateral token mint. */
    collateralMint: PublicKey;
    /** Number of decimal places for the collateral mint. */
    collateralDecimals: number;
    /** Amount to deposit (in native token units). */
    amount: bigint;
    /** Token program to use (defaults to TOKEN_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link BadDebtBackstopModule.withdrawFromBackstop}.
 */
export interface WithdrawFromBackstopArgs {
    /** Insurance fund token account (source). */
    insuranceFund: PublicKey;
    /** Insurance fund authority signer. */
    insuranceFundAuthority: PublicKey;
    /** Destination token account (receives withdrawn tokens). */
    destinationTokenAccount: PublicKey;
    /** The collateral token mint. */
    collateralMint: PublicKey;
    /** Number of decimal places for the collateral mint. */
    collateralDecimals: number;
    /** Amount to withdraw (in native token units). */
    amount: bigint;
    /** Token program to use (defaults to TOKEN_PROGRAM_ID). */
    tokenProgram?: PublicKey;
}
/**
 * Parameters for {@link BadDebtBackstopModule.triggerBadDebtSocialization}.
 * Alias for {@link TriggerBackstopArgs} — maps to the on-chain `trigger_backstop` instruction.
 */
export type TriggerBadDebtSocializationArgs = TriggerBackstopArgs;
/**
 * Backstop fund state — combines on-chain config with live insurance fund balance.
 */
export interface BackstopFundState {
    /** Insurance fund vault pubkey (PublicKey.default() when disabled). */
    insuranceFundPubkey: PublicKey;
    /** Maximum backstop draw in bps of net supply (0 = unlimited). */
    maxBackstopBps: number;
    /** Whether the backstop is configured and enabled. */
    enabled: boolean;
    /** Current token balance in the insurance fund vault (native units). */
    fundBalance: bigint;
    /** Token mint held by the insurance fund. */
    fundMint: PublicKey;
}
/**
 * BadDebtBackstopModule — SDK client for SSS-097 bad-debt backstop instructions.
 *
 * Wraps:
 * - `set_backstop_params` — authority-only; configure the insurance fund vault
 *   and max backstop draw cap on the `StablecoinConfig` (preset 3 only).
 * - `trigger_backstop` — CPI-only (must be signed by config PDA); draws up to
 *   `max_backstop_bps` of net supply from the insurance fund into the reserve
 *   vault to cover a post-liquidation collateral shortfall.
 *
 * Preset restriction: both instructions require `config.preset == 3`.
 *
 * @example
 * ```ts
 * import { BadDebtBackstopModule } from '@sss/sdk';
 * import { PublicKey } from '@solana/web3.js';
 * import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
 *
 * const backstop = new BadDebtBackstopModule(provider, programId);
 *
 * // Authority: configure insurance fund (500 bps = 5% max draw)
 * await backstop.setBackstopParams({
 *   mint,
 *   insuranceFundPubkey: insuranceFundTokenAccount,
 *   maxBackstopBps: 500,
 * });
 *
 * // Read current config
 * const config = await backstop.fetchBackstopConfig(mint);
 * console.log(config.enabled, config.maxBackstopBps); // true, 500
 *
 * // Off-chain: estimate max draw
 * const maxDraw = backstop.computeMaxDraw({ netSupply: 1_000_000n, maxBackstopBps: 500, shortfall: 40_000n });
 * console.log(maxDraw); // 50_000n (capped by shortfall: 40_000n)
 * ```
 */
export declare class BadDebtBackstopModule {
    private readonly provider;
    private readonly programId;
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derives the `StablecoinConfig` PDA for a given mint.
     */
    configPda(mint: PublicKey): [PublicKey, number];
    /**
     * Configure the insurance fund vault and max backstop draw cap.
     *
     * Only the stablecoin `authority` may call this (preset 3 only).
     * Pass `PublicKey.default()` for `insuranceFundPubkey` to disable the backstop.
     *
     * @param args.mint                 - The SSS-3 stablecoin mint.
     * @param args.insuranceFundPubkey  - Insurance fund token account (or default to disable).
     * @param args.maxBackstopBps       - Max draw in bps of net supply (0–10_000). 0 = unlimited.
     * @returns Transaction signature.
     * @throws When `maxBackstopBps` > {@link MAX_BACKSTOP_BPS}.
     */
    setBackstopParams(args: SetBackstopParamsArgs): Promise<TransactionSignature>;
    /**
     * Trigger the bad-debt backstop after a liquidation leaves collateral < debt.
     *
     * **NOTE**: This instruction is CPI-only on-chain — the config PDA must be the
     * signer, which means `trigger_backstop` can only be called by the `cdp_liquidate`
     * handler.  This SDK method is provided for simulation, local-validator testing,
     * and composable transaction building only.
     *
     * Draws `min(maxDraw, insuranceFundBalance)` from the insurance fund into the
     * reserve vault.  Emits `BadDebtTriggered`.
     *
     * BUG-031 fix: the shortfall is now computed entirely on-chain from the CDP
     * position and oracle price feed — callers no longer supply `shortfallAmount`.
     *
     * @param args.mint                   - The SSS-3 stablecoin mint.
     * @param args.cdpOwner               - CDP owner whose position has bad debt.
     * @param args.oraclePriceFeed        - Oracle price feed account.
     * @param args.oracleConsensus        - Optional OracleConsensus PDA (when FLAG_MULTI_ORACLE_CONSENSUS set).
     * @param args.insuranceFund          - Insurance fund token account (source).
     * @param args.reserveVault           - Reserve vault token account (destination).
     * @param args.collateralMint         - Collateral token mint.
     * @param args.insuranceFundAuthority - Signer authorising the insurance fund transfer.
     * @param args.collateralTokenProgram - Token program for collateral.
     * @returns Transaction signature.
     */
    triggerBackstop(args: TriggerBackstopArgs): Promise<TransactionSignature>;
    /**
     * Fetch the backstop configuration from `StablecoinConfig`.
     *
     * Reads `insurance_fund_pubkey` (Pubkey, 32 bytes) and `max_backstop_bps`
     * (u16) from the raw account data.
     *
     * @param mint - The stablecoin mint.
     * @returns {@link BackstopConfig} with the current backstop settings.
     */
    fetchBackstopConfig(mint: PublicKey): Promise<BackstopConfig>;
    /**
     * Returns `true` when the backstop is currently enabled for a mint.
     * (i.e. `insurance_fund_pubkey` is not the default zero pubkey)
     */
    isBackstopEnabled(mint: PublicKey): Promise<boolean>;
    /**
     * Compute the maximum backstop draw given on-chain parameters.
     *
     * Replicates the on-chain logic from `trigger_backstop_handler`:
     * ```
     * max_draw = if max_backstop_bps == 0 {
     *   shortfall
     * } else {
     *   min(net_supply * max_backstop_bps / 10_000, shortfall)
     * }
     * actual_draw = min(max_draw, insurance_fund_balance)
     * ```
     *
     * @param params.netSupply          - Total outstanding debt (net_supply).
     * @param params.maxBackstopBps     - Max draw cap in bps (0 = unlimited).
     * @param params.shortfall          - Post-liquidation shortfall amount.
     * @param params.insuranceFundBalance - Available insurance fund balance.
     * @returns The estimated backstop draw amount.
     */
    computeMaxDraw(params: {
        netSupply: bigint;
        maxBackstopBps: number;
        shortfall: bigint;
        insuranceFundBalance?: bigint;
    }): bigint;
    /**
     * Compute the remaining shortfall after a backstop draw.
     *
     * @param shortfall   - Original shortfall.
     * @param backstopDraw - Amount drawn from insurance fund.
     * @returns Remaining shortfall (0 if fully covered).
     */
    computeRemainingShortfall(shortfall: bigint, backstopDraw: bigint): bigint;
    /**
     * Contribute collateral tokens to the insurance fund (backstop vault).
     *
     * Builds and sends an SPL token transfer from the contributor's source account
     * into the configured insurance fund token account.  The insurance fund pubkey
     * must already be set via {@link setBackstopParams}.
     *
     * This is an **off-chain-orchestrated** deposit: the contributor signs the
     * SPL token transfer directly.  No additional on-chain SSS instruction is
     * required since the insurance fund is an externally-managed token account.
     *
     * @param args.insuranceFund          - Destination: the configured insurance fund token account.
     * @param args.sourceTokenAccount     - Source: contributor's collateral token account.
     * @param args.contributor            - Contributor's public key (must sign).
     * @param args.collateralMint         - Collateral token mint.
     * @param args.collateralDecimals     - Decimals of the collateral mint.
     * @param args.amount                 - Amount to deposit (native units, must be > 0).
     * @param args.tokenProgram           - Token program (default: TOKEN_PROGRAM_ID).
     * @returns Transaction signature.
     * @throws When amount is 0 or negative.
     */
    contributeToBackstop(args: ContributeToBackstopArgs): Promise<TransactionSignature>;
    /**
     * Withdraw collateral tokens from the insurance fund (backstop vault).
     *
     * Builds and sends an SPL token transfer from the insurance fund to a
     * destination account.  The insurance fund authority must sign.
     *
     * @param args.insuranceFund              - Source: insurance fund token account.
     * @param args.insuranceFundAuthority     - Authority that controls the insurance fund.
     * @param args.destinationTokenAccount    - Destination token account.
     * @param args.collateralMint             - Collateral token mint.
     * @param args.collateralDecimals         - Decimals of the collateral mint.
     * @param args.amount                     - Amount to withdraw (native units, must be > 0).
     * @param args.tokenProgram               - Token program (default: TOKEN_PROGRAM_ID).
     * @returns Transaction signature.
     * @throws When amount is 0 or negative.
     */
    withdrawFromBackstop(args: WithdrawFromBackstopArgs): Promise<TransactionSignature>;
    /**
     * Trigger bad-debt socialization — alias for {@link triggerBackstop}.
     *
     * Maps to the on-chain `trigger_backstop` instruction which draws collateral
     * from the insurance fund to cover a post-liquidation shortfall.  Use this
     * alias when integrating SSS-100 socialization flows.
     *
     * @param args - Same as {@link TriggerBackstopArgs}.
     * @returns Transaction signature.
     */
    triggerBadDebtSocialization(args: TriggerBadDebtSocializationArgs): Promise<TransactionSignature>;
    /**
     * Fetch live backstop fund state: config parameters + current fund balance.
     *
     * Reads the `StablecoinConfig` PDA to get `insurance_fund_pubkey` and
     * `max_backstop_bps`, then fetches the insurance fund token account to
     * retrieve its current balance and mint.
     *
     * @param mint - The stablecoin mint.
     * @returns {@link BackstopFundState} with config + live balance.
     * @throws When the insurance fund account is not found or backstop is disabled.
     */
    fetchBackstopFundState(mint: PublicKey): Promise<BackstopFundState>;
    /**
     * Compute the coverage ratio of the insurance fund.
     *
     * Returns the ratio of fund balance to net supply as a fraction (0.0–N).
     * A ratio ≥ 1.0 means the fund can cover the full net supply shortfall.
     *
     * @param fundBalance - Current insurance fund balance (native units).
     * @param netSupply   - Outstanding stablecoin supply / total debt (native units).
     * @returns Coverage ratio as a number (0.0 when netSupply = 0).
     */
    computeCoverageRatio(fundBalance: bigint, netSupply: bigint): number;
    /**
     * Build a `transfer_checked` SPL instruction manually, avoiding a full
     * @solana/spl-token import dependency.
     *
     * transfer_checked instruction layout:
     *   [0]      instruction index: 12 (u8)
     *   [1..8]   amount: u64 LE
     *   [9]      decimals: u8
     */
    private _buildTransferCheckedIx;
}
//# sourceMappingURL=BadDebtBackstopModule.d.ts.map