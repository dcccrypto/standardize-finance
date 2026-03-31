import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Maximum annual stability fee: 20% (2000 bps).
 * Matches `MAX_STABILITY_FEE_BPS` in `programs/sss-token/src/instructions/stability_fee.rs`.
 */
export declare const MAX_STABILITY_FEE_BPS = 2000;
/**
 * Seconds per non-leap year.  Used in fee accrual formula.
 */
export declare const SECS_PER_YEAR: number;
/**
 * Parameters for {@link StabilityFeeModule.setStabilityFee}.
 */
export interface SetStabilityFeeArgs {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /**
     * Annual stability fee in basis points (e.g. 200 = 2% p.a.).
     * 0 disables the fee.  Max = 2000 (20%).
     */
    feeBps: number;
}
/**
 * Parameters for {@link StabilityFeeModule.collectStabilityFee}.
 */
export interface CollectStabilityFeeArgs {
    /** The SSS-3 stablecoin mint. */
    mint: PublicKey;
    /**
     * The CDP position owner (debtor). Used to derive the CdpPosition PDA.
     * Does NOT need to sign — any whitelisted keeper or authority can call this
     * (BUG-015 fix: caller is the signer, not the debtor).
     */
    debtor: PublicKey;
    /** The debtor's SSS token account (Token-2022). */
    debtorSssAccount: PublicKey;
}
/**
 * On-chain stability fee configuration read from `StablecoinConfig`.
 */
export interface StabilityFeeConfig {
    /**
     * Annual stability fee in basis points.
     * 0 = fee disabled.
     */
    stabilityFeeBps: number;
}
/**
 * Accrual state from a `CdpPosition` account.
 */
export interface CdpStabilityFeeState {
    /** Unix timestamp of last fee accrual (0 if never collected). */
    lastFeeAccrual: bigint;
    /** Cumulative stability fees accrued (in SSS native units). */
    accruedFees: bigint;
}
/**
 * Off-chain preview of what `collect_stability_fee` would burn right now.
 */
export interface StabilityFeePreview {
    /** Annual fee rate in bps. */
    feeBps: number;
    /** Current outstanding debt in SSS native units. */
    debtAmount: bigint;
    /** Elapsed seconds since last accrual. */
    elapsedSecs: bigint;
    /** Estimated fee to be burned (simple interest, truncated). */
    estimatedFee: bigint;
}
/**
 * StabilityFeeModule — SDK client for SSS-092 stability fee instructions.
 *
 * Wraps:
 * - `set_stability_fee` — authority-only; configures the annual fee rate.
 * - `collect_stability_fee` — permissionless (keeper-friendly); accrues and
 *   burns outstanding fees from the debtor's SSS token account.
 *
 * Fee formula (simple interest, not compound):
 * ```
 * fee = debt_amount × stability_fee_bps × elapsed_secs
 *       ─────────────────────────────────────────────
 *                  10_000 × SECS_PER_YEAR
 * ```
 *
 * @example
 * ```ts
 * import { StabilityFeeModule } from '@sss/sdk';
 *
 * const sf = new StabilityFeeModule(provider, programId);
 *
 * // Authority: set 2% annual stability fee
 * await sf.setStabilityFee({ mint, feeBps: 200 });
 *
 * // Keeper: collect accrued fees for a debtor position
 * await sf.collectStabilityFee({ mint, debtor, debtorSssAccount });
 *
 * // Read current fee rate
 * const config = await sf.getStabilityFeeConfig(mint);
 * console.log(config.stabilityFeeBps); // 200
 *
 * // Read accrued state for a position
 * const state = await sf.getCdpStabilityFeeState(mint, debtor);
 * console.log(state.accruedFees); // BigInt
 * ```
 */
export declare class StabilityFeeModule {
    private readonly provider;
    private readonly programId;
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derives the `StablecoinConfig` PDA for a given mint.
     */
    configPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derives the `CdpPosition` PDA for a given mint + owner.
     */
    cdpPositionPda(mint: PublicKey, owner: PublicKey): [PublicKey, number];
    /**
     * Set the annual stability fee for a CDP stablecoin.
     *
     * Only the stablecoin `authority` may call this.  The fee takes effect on
     * the next `collect_stability_fee` call.
     *
     * @param args.mint   - The SSS-3 stablecoin mint.
     * @param args.feeBps - Annual fee in basis points (0–2000). 0 disables fee.
     * @returns Transaction signature.
     * @throws When `feeBps` exceeds {@link MAX_STABILITY_FEE_BPS}.
     */
    setStabilityFee(args: SetStabilityFeeArgs): Promise<TransactionSignature>;
    /**
     * Accrue and burn stability fees for a CDP position.
     *
     * Permissionless — keepers may call this on behalf of any debtor (BUG-015 fix).
     * The `caller` (provider wallet) is the signer; the `debtor` is a read-only
     * CHECK account used only for CdpPosition PDA seed derivation.
     *
     * No-ops (returns immediately without sending a transaction) when:
     * - `stability_fee_bps == 0` on-chain.
     * - Less than 1 second has elapsed since last accrual.
     *
     * Account order (matches IDL for `collect_stability_fee`):
     * 1. caller        — signer, writable (keeper or authority)
     * 2. config        — writable (PDA keyed by sss_mint)
     * 3. sss_mint      — writable
     * 4. debtor        — read-only CHECK (PDA seed only, no signature needed)
     * 5. cdp_position  — writable (PDA derived from [seed, sss_mint, debtor])
     * 6. debtor_sss_account — writable (fees burned from here)
     * 7. token_program — read-only
     *
     * @param args.mint             - The SSS-3 stablecoin mint.
     * @param args.debtor           - CDP position owner (NOT the signer; used for PDA derivation).
     * @param args.debtorSssAccount - Debtor's SSS token-2022 account (fees burned from here).
     * @returns Transaction signature, or `null` when the instruction would no-op.
     */
    collectStabilityFee(args: CollectStabilityFeeArgs): Promise<TransactionSignature | null>;
    /**
     * Fetch the current stability fee configuration from `StablecoinConfig`.
     *
     * Reads `stability_fee_bps` (u16) from the raw account data.
     *
     * @param mint - The stablecoin mint.
     * @returns {@link StabilityFeeConfig} with the current fee rate.
     */
    getStabilityFeeConfig(mint: PublicKey): Promise<StabilityFeeConfig>;
    /**
     * Fetch accrued fee state from a `CdpPosition` account.
     *
     * Returns `lastFeeAccrual` (unix timestamp) and `accruedFees` (cumulative
     * fees burned since position opened).
     *
     * @param mint  - The stablecoin mint.
     * @param owner - The CDP position owner.
     * @returns {@link CdpStabilityFeeState}.
     */
    getCdpStabilityFeeState(mint: PublicKey, owner: PublicKey): Promise<CdpStabilityFeeState>;
    /**
     * Preview the estimated stability fee that would be collected right now.
     *
     * Does not send any transaction.  Useful for UI display.
     *
     * @param mint  - The stablecoin mint.
     * @param owner - The CDP position owner.
     * @returns {@link StabilityFeePreview} with estimated burn amount.
     */
    previewAccruedFee(mint: PublicKey, owner: PublicKey): Promise<StabilityFeePreview>;
    /**
     * Returns `true` when the stability fee is currently enabled for a mint.
     */
    isFeeEnabled(mint: PublicKey): Promise<boolean>;
    /**
     * Annualised fee rate as a decimal (e.g. 0.02 for 2% p.a.).
     * Returns 0 when fee is disabled.
     */
    annualFeeRate(mint: PublicKey): Promise<number>;
}
//# sourceMappingURL=StabilityFeeModule.d.ts.map