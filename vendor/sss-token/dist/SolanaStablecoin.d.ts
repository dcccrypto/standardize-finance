import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
import { BurnParams, DepositCollateralParams, FreezeParams, MintParams, ProposeAuthorityParams, RedeemParams, RevokeMinterParams, SdkOptions, SssConfig, UpdateMinterParams, UpdateRolesParams } from './types';
/** Deployed program IDs (devnet + localnet) — matches Anchor.toml (SSS-DEVNET-002) */
export declare const SSS_TOKEN_PROGRAM_ID: PublicKey;
export declare const SSS_TRANSFER_HOOK_PROGRAM_ID: PublicKey;
/**
 * Main SDK class for the Solana Stablecoin Standard.
 *
 * @example SSS-1 (minimal)
 * ```ts
 * const stablecoin = await SolanaStablecoin.create(provider, {
 *   preset: 'SSS-1',
 *   name: 'My Stable',
 *   symbol: 'MST',
 *   decimals: 6,
 * });
 * ```
 *
 * @example SSS-2 (compliant)
 * ```ts
 * const stablecoin = await SolanaStablecoin.create(provider, {
 *   preset: 'SSS-2',
 *   name: 'USD Stable',
 *   symbol: 'USDS',
 *   decimals: 6,
 *   transferHookProgram: hookProgramId,
 * });
 * ```
 */
export declare class SolanaStablecoin {
    readonly provider: AnchorProvider;
    readonly mint: PublicKey;
    readonly config: SssConfig;
    readonly configPda: PublicKey;
    private readonly programId;
    private constructor();
    /**
     * Derive the config PDA for a given mint.
     */
    static getConfigPda(mint: PublicKey, programId?: PublicKey): [PublicKey, number];
    /**
     * Derive the minter PDA.
     */
    static getMinterPda(configPda: PublicKey, minter: PublicKey, programId?: PublicKey): [PublicKey, number];
    /**
     * Create and initialize a new stablecoin mint via the on-chain program.
     *
     * Calls the `initialize` instruction which:
     *  - Creates the Token-2022 mint account
     *  - Initialises the StablecoinConfig PDA
     *  - Stores preset, authorities, decimals, and optional transfer hook
     *
     * This is the primary entry point — it handles both SSS-1 and SSS-2.
     */
    static create(provider: AnchorProvider, config: SssConfig, options?: Partial<SdkOptions>): Promise<SolanaStablecoin>;
    /**
     * Load an existing stablecoin by mint address.
     */
    static load(provider: AnchorProvider, mint: PublicKey, config: SssConfig, options?: Partial<SdkOptions>): Promise<SolanaStablecoin>;
    /**
     * Mint tokens to a recipient via the on-chain `mint` instruction.
     *
     * The caller (provider.wallet) must be a registered minter with sufficient
     * remaining cap. The recipient ATA is created if it does not yet exist.
     */
    mintTo(params: MintParams): Promise<TransactionSignature>;
    /**
     * Burn tokens from a source account via the on-chain `burn` instruction.
     *
     * The caller (provider.wallet) must be a registered minter.
     */
    burnFrom(params: BurnParams): Promise<TransactionSignature>;
    /**
     * Freeze a token account (compliance action).
     * Calls the on-chain `freeze_account` instruction — the program does CPI
     * with the config PDA as the freeze authority signer.
     * Caller (provider.wallet) must be the compliance authority.
     */
    freeze(params: FreezeParams): Promise<TransactionSignature>;
    /**
     * Thaw a frozen token account.
     * Calls the on-chain `thaw_account` instruction — the program does CPI
     * with the config PDA as the freeze authority signer.
     * Caller (provider.wallet) must be the compliance authority.
     */
    thaw(params: FreezeParams): Promise<TransactionSignature>;
    /**
     * Pause the stablecoin — rejects all mint operations while paused.
     * Caller must be the admin authority.
     */
    pause(): Promise<TransactionSignature>;
    /**
     * Unpause the stablecoin — re-enables minting.
     * Caller must be the admin authority.
     */
    unpause(): Promise<TransactionSignature>;
    /**
     * Register or update a minter with a cap.
     * Caller must be the admin authority.
     *
     * @param params.minter  - The public key to authorize as a minter.
     * @param params.cap     - Maximum tokens (in base units) this minter may
     *                         mint in total. Pass `0n` for unlimited.
     */
    updateMinter(params: UpdateMinterParams): Promise<TransactionSignature>;
    /**
     * Revoke a minter — closes the minter PDA and removes their authorization.
     * Caller must be the admin authority.
     */
    revokeMinter(params: RevokeMinterParams): Promise<TransactionSignature>;
    /**
     * Transfer the admin or compliance authority to a new keypair.
     * Caller must be the current admin authority.
     *
     * Pass only the fields you want to update — omitted fields are left unchanged.
     *
     * @deprecated For two-step authority transfer, use `proposeAuthority` +
     * `acceptAuthority` / `acceptComplianceAuthority` instead.
     */
    updateRoles(params: UpdateRolesParams): Promise<TransactionSignature>;
    /**
     * Propose a new admin or compliance authority (step 1 of two-step transfer).
     *
     * Sets `pending_authority` or `pending_compliance_authority` in the config PDA.
     * The proposed party must call `acceptAuthority` / `acceptComplianceAuthority`
     * to complete the transfer.
     *
     * @param params.proposed - The proposed new authority public key.
     * @param isCompliance    - `true` to propose a new compliance authority;
     *                          `false` (default) to propose a new admin authority.
     */
    proposeAuthority(params: ProposeAuthorityParams, isCompliance?: boolean): Promise<TransactionSignature>;
    /**
     * Accept a pending admin authority transfer (step 2 of two-step transfer).
     *
     * Must be called by the wallet that was set as `pending_authority`.
     * Completes the transfer and emits `AuthorityAccepted`.
     */
    acceptAuthority(): Promise<TransactionSignature>;
    /**
     * Accept a pending compliance authority transfer (step 2 of two-step transfer).
     *
     * Must be called by the wallet that was set as `pending_compliance_authority`.
     * Completes the transfer and emits `AuthorityAccepted` with `is_compliance = true`.
     */
    acceptComplianceAuthority(): Promise<TransactionSignature>;
    /**
     * Deposit collateral into the reserve vault (SSS-3 only).
     *
     * Caller (provider.wallet) must be a registered minter.
     * Emits `CollateralDeposited`.
     */
    depositCollateral(params: DepositCollateralParams): Promise<TransactionSignature>;
    /**
     * Redeem SSS tokens for collateral from the reserve vault (SSS-3 only).
     *
     * Burns `amount` SSS tokens and transfers proportional collateral back to
     * the redeemer.  Emits `CollateralRedeemed`.
     */
    redeem(params: RedeemParams): Promise<TransactionSignature>;
    /**
     * Load the Anchor program instance (lazy, cached per instance).
     * @internal
     */
    private _program;
    private _loadProgram;
    /**
     * Get the total supply info for this mint by reading the on-chain
     * StablecoinConfig PDA.  Falls back to the raw Token-2022 mint supply if
     * the config account does not yet exist (e.g. unit-test environments where
     * the program has not been initialised).
     */
    getTotalSupply(): Promise<{
        totalMinted: bigint;
        totalBurned: bigint;
        circulatingSupply: bigint;
    }>;
}
//# sourceMappingURL=SolanaStablecoin.d.ts.map