import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * @deprecated **SECURITY BUG — do not use.**
 *
 * `FLAG_CIRCUIT_BREAKER` is `1n << 7n` (0x80, bit 7) which does NOT match the
 * on-chain constant. The Anchor program uses `FLAG_CIRCUIT_BREAKER_V2 = 0x01`
 * (bit 0) for circuit-breaker enforcement. Calling
 * `setFeatureFlag({ flag: FLAG_CIRCUIT_BREAKER })` sets bit 7, which the program
 * ignores — the circuit breaker is **never actually triggered**.
 *
 * **Migration**: replace all usages with `FLAG_CIRCUIT_BREAKER_V2` from
 * `CircuitBreakerModule`:
 *
 * ```ts
 * // Before (broken):
 * import { FLAG_CIRCUIT_BREAKER } from './FeatureFlagsModule';
 *
 * // After (correct):
 * import { FLAG_CIRCUIT_BREAKER_V2 } from './CircuitBreakerModule';
 * await ff.setFeatureFlag({ mint, flag: FLAG_CIRCUIT_BREAKER_V2 });
 * ```
 *
 * This constant is retained for backward compatibility only. It will be
 * removed in the next major release.
 */
export declare const FLAG_CIRCUIT_BREAKER: bigint;
/**
 * Parameters for `setFeatureFlag` and `clearFeatureFlag`.
 */
export interface FeatureFlagParams {
    /** The stablecoin mint whose config will be updated. */
    mint: PublicKey;
    /** The feature flag bit to set or clear (e.g. `FLAG_CIRCUIT_BREAKER`). */
    flag: bigint;
}
/**
 * FeatureFlagsModule — SDK client for the SSS feature-flags system (SSS-059).
 *
 * Wraps `set_feature_flag`, `clear_feature_flag` anchor instructions and
 * provides a pure client-side `isFeatureFlagSet` helper that reads
 * `StablecoinConfig.feature_flags` from on-chain data.
 *
 * **Circuit-breaker pattern**: set `FLAG_CIRCUIT_BREAKER` to halt all
 * mint/burn operations without pausing the whole token; clear it to resume.
 *
 * @example
 * ```ts
 * import { FeatureFlagsModule, FLAG_CIRCUIT_BREAKER } from '@sss/sdk';
 *
 * const ff = new FeatureFlagsModule(provider, programId);
 *
 * // Enable circuit breaker
 * await ff.setFeatureFlag({ mint, flag: FLAG_CIRCUIT_BREAKER });
 *
 * // Check status
 * const active = await ff.isFeatureFlagSet(mint, FLAG_CIRCUIT_BREAKER);
 * console.log('Circuit breaker active:', active);
 *
 * // Resume operations
 * await ff.clearFeatureFlag({ mint, flag: FLAG_CIRCUIT_BREAKER });
 * ```
 */
export declare class FeatureFlagsModule {
    private readonly provider;
    private readonly programId;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    /**
     * @param provider   Anchor provider (wallet must be the admin authority to
     *                   call set/clear).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Set a feature flag bit on the `StablecoinConfig` for this mint.
     *
     * Calls the `set_feature_flag` instruction on the SSS token program.
     * The wallet in `provider` must be the current admin authority.
     *
     * @param params  `{ mint, flag }` — which mint and which flag bit.
     * @returns       Transaction signature.
     * @throws        If the signer is not the admin authority.
     */
    setFeatureFlag(params: FeatureFlagParams): Promise<TransactionSignature>;
    /**
     * Clear a feature flag bit on the `StablecoinConfig` for this mint.
     *
     * Calls the `clear_feature_flag` instruction on the SSS token program.
     * The wallet in `provider` must be the current admin authority.
     *
     * @param params  `{ mint, flag }` — which mint and which flag bit.
     * @returns       Transaction signature.
     * @throws        If the signer is not the admin authority.
     */
    clearFeatureFlag(params: FeatureFlagParams): Promise<TransactionSignature>;
    /**
     * Check whether a specific feature flag bit is set for the given mint.
     *
     * Reads `StablecoinConfig.feature_flags` by parsing the raw on-chain
     * account data.  Does **not** require an IDL — works with the raw
     * account layout.
     *
     * `StablecoinConfig` layout (after discriminator):
     * ```
     * [0..8]   discriminator
     * [8..40]  mint          (Pubkey, 32 bytes)
     * [40..72] authority     (Pubkey, 32 bytes)
     * [72..104] comp_authority (Pubkey, 32 bytes)
     * [104..136] pending_authority (Pubkey, 32 bytes)
     * [136..168] pending_comp_authority (Pubkey, 32 bytes)
     * [168..169] preset        (u8, 1 byte)
     * [169..177] feature_flags (u64, 8 bytes LE)
     * ...
     * ```
     *
     * @param mint  The stablecoin mint to inspect.
     * @param flag  The flag bit to test (e.g. `FLAG_CIRCUIT_BREAKER`).
     * @returns     `true` if the flag is set, `false` if not or if the account
     *              doesn't exist yet.
     */
    isFeatureFlagSet(mint: PublicKey, flag: bigint): Promise<boolean>;
    /**
     * Read the raw `feature_flags` u64 from the `StablecoinConfig` for the
     * given mint.  Returns `0n` if the account does not exist.
     *
     * @param mint  The stablecoin mint to inspect.
     */
    getFeatureFlags(mint: PublicKey): Promise<bigint>;
    /**
     * Parse `feature_flags` from raw `StablecoinConfig` account data.
     *
     * Layout offsets (correct on-chain StablecoinConfig field order):
     * - discriminator: 8 bytes          → offset 0
     * - mint (Pubkey): 32               → offset 8
     * - authority (Pubkey): 32          → offset 40
     * - compliance_authority (Pubkey): 32 → offset 72
     * - preset (u8): 1                  → offset 104
     * - paused (bool): 1                → offset 105
     * - total_minted (u64): 8           → offset 106
     * - total_burned (u64): 8           → offset 114
     * - transfer_hook_program (Pubkey): 32 → offset 122
     * - collateral_mint (Pubkey): 32    → offset 154
     * - reserve_vault (Pubkey): 32      → offset 186
     * - total_collateral (u64): 8       → offset 218
     * - max_supply (u64): 8             → offset 226
     * - pending_authority (Pubkey): 32  → offset 234
     * - pending_compliance_authority (Pubkey): 32 → offset 266
     * - feature_flags (u64 LE): 8       → offset 298
     *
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
//# sourceMappingURL=FeatureFlagsModule.d.ts.map