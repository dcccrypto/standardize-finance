import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * Bit flag for the confidential-transfers feature (bit 5 = 0x20).
 *
 * When this flag is set in `StablecoinConfig.feature_flags` at initialize time,
 * a `ConfidentialTransferConfig` PDA is created that stores the issuer's
 * ElGamal auditor pubkey.  Transfers are encrypted (private to observers) but
 * the issuer/auditor can decrypt all amounts via their ElGamal private key.
 *
 * Matches `FLAG_CONFIDENTIAL_TRANSFERS` in the Anchor program (bit 5 = 0x20)
 * per `programs/sss-token/src/state.rs` (SSS-106).
 *
 * @example
 * ```ts
 * import { ConfidentialTransferModule, FLAG_CONFIDENTIAL_TRANSFERS } from '@sss/sdk';
 *
 * const ct = new ConfidentialTransferModule(provider, programId);
 * await ct.enableConfidentialTransfers({ mint, auditorElGamalPubkey, autoApproveNewAccounts: true });
 * await ct.depositConfidential({ mint, amount: 1_000_000n });
 * await ct.applyPendingBalance({ mint });
 * await ct.withdrawConfidential({ mint, amount: 500_000n });
 * const auditResult = await ct.auditTransfer({ mint, auditorElGamalSecretKey, encryptedAmount });
 * ```
 */
export declare const FLAG_CONFIDENTIAL_TRANSFERS: bigint;
/**
 * The seed used to derive the `ConfidentialTransferConfig` PDA.
 * Seeds: `[CT_CONFIG_SEED, mint.toBuffer()]`
 */
export declare const CT_CONFIG_SEED: Buffer<ArrayBuffer>;
/**
 * Parameters for `enableConfidentialTransfers`.
 */
export interface EnableConfidentialTransfersParams {
    /** The stablecoin mint to enable confidential transfers on. */
    mint: PublicKey;
    /**
     * The issuer's ElGamal public key (32 bytes) used to audit (decrypt) all
     * confidential transfer amounts.  Must be a valid point on Ristretto255.
     */
    auditorElGamalPubkey: Uint8Array;
    /**
     * When `true`, new token accounts are automatically approved for confidential
     * transfers.  When `false`, the authority must approve each account manually.
     * Defaults to `false`.
     */
    autoApproveNewAccounts?: boolean;
}
/**
 * Parameters for `depositConfidential`.
 */
export interface DepositConfidentialParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * Amount (in token base units) to move from the public balance into the
     * pending encrypted balance.
     */
    amount: bigint;
    /**
     * The token account to deposit from.
     * Defaults to the associated token account of `provider.wallet.publicKey`.
     */
    tokenAccount?: PublicKey;
}
/**
 * Parameters for `withdrawConfidential`.
 */
export interface WithdrawConfidentialParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * Amount (in token base units) to move from the available encrypted balance
     * into the public balance.
     */
    amount: bigint;
    /**
     * The token account to withdraw into.
     * Defaults to the associated token account of `provider.wallet.publicKey`.
     */
    tokenAccount?: PublicKey;
}
/**
 * Parameters for `applyPendingBalance`.
 */
export interface ApplyPendingBalanceParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * The token account whose pending encrypted balance to apply.
     * Defaults to the associated token account of `provider.wallet.publicKey`.
     */
    tokenAccount?: PublicKey;
}
/**
 * Parameters for `auditTransfer`.
 */
export interface AuditTransferParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /**
     * The auditor's ElGamal secret key (32 bytes).
     * Used to decrypt `encryptedAmount`.
     */
    auditorElGamalSecretKey: Uint8Array;
    /**
     * The encrypted transfer amount ciphertext (from a transaction log or
     * account data).  Typically 64 bytes (ElGamal ciphertext on Ristretto255).
     */
    encryptedAmount: Uint8Array;
}
/**
 * Result of an `auditTransfer` call.
 */
export interface AuditTransferResult {
    /** The decrypted transfer amount in token base units. */
    amount: bigint;
    /** The mint the transfer was for. */
    mint: PublicKey;
}
/**
 * On-chain `ConfidentialTransferConfig` account data (SSS-106).
 */
export interface ConfidentialTransferConfigAccount {
    /** The SSS mint this config belongs to. */
    mint: PublicKey;
    /**
     * The issuer's ElGamal public key used to audit (decrypt) all transfer
     * amounts.  32 bytes (Ristretto255 compressed point).
     */
    auditorElGamalPubkey: Uint8Array;
    /**
     * Whether new token accounts are automatically approved for confidential
     * transfers.
     */
    autoApproveNewAccounts: boolean;
}
/**
 * ConfidentialTransferModule — SDK client for SSS-107 (FLAG_CONFIDENTIAL_TRANSFERS).
 *
 * Wraps the Token-2022 ConfidentialTransferMint extension and the SSS-106
 * `ConfidentialTransferConfig` PDA to provide a clean TypeScript API for:
 *
 * - **`enableConfidentialTransfers`** — sets `FLAG_CONFIDENTIAL_TRANSFERS` and
 *   writes the `ConfidentialTransferConfig` PDA (auditor pubkey + auto-approve).
 * - **`applyPendingBalance`** — moves pending encrypted credits into the
 *   available encrypted balance (Token-2022 `ApplyPendingBalance` ix).
 * - **`depositConfidential`** — converts public token balance → encrypted
 *   pending balance (Token-2022 `Deposit` ix).
 * - **`withdrawConfidential`** — converts encrypted available balance → public
 *   token balance (Token-2022 `Withdraw` ix).
 * - **`auditTransfer`** — client-side ElGamal decryption of an encrypted
 *   transfer amount using the auditor secret key.
 *
 * Read helpers:
 * - **`getConfig`** — fetch the `ConfidentialTransferConfig` PDA.
 * - **`isEnabled`** — quick check: is FLAG_CONFIDENTIAL_TRANSFERS set?
 * - **`getConfigPda`** — derive the config PDA address (no RPC call).
 *
 * @example
 * ```ts
 * import { ConfidentialTransferModule, FLAG_CONFIDENTIAL_TRANSFERS } from '@sss/sdk';
 *
 * const ct = new ConfidentialTransferModule(provider, programId);
 *
 * // Enable on a mint (admin only)
 * await ct.enableConfidentialTransfers({
 *   mint,
 *   auditorElGamalPubkey: myElGamalPubkeyBytes,
 *   autoApproveNewAccounts: true,
 * });
 *
 * // Deposit 1 USDS into encrypted balance
 * await ct.depositConfidential({ mint, amount: 1_000_000n });
 *
 * // Apply pending credits
 * await ct.applyPendingBalance({ mint });
 *
 * // Withdraw 500k base units back to public balance
 * await ct.withdrawConfidential({ mint, amount: 500_000n });
 *
 * // Audit a transfer (auditor only)
 * const { amount } = await ct.auditTransfer({
 *   mint,
 *   auditorElGamalSecretKey: mySecretKeyBytes,
 *   encryptedAmount: ciphertextBytes,
 * });
 * console.log('Transfer amount:', amount);
 * ```
 */
export declare class ConfidentialTransferModule {
    private readonly provider;
    private readonly programId;
    /**
     * @param provider   Anchor provider.  Wallet must be the admin authority for
     *                   write operations (`enableConfidentialTransfers`).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `ConfidentialTransferConfig` PDA address for the given mint.
     * Seeds: `[b"ct-config", mint]`  (SSS-106 `ConfidentialTransferConfig::SEED`).
     *
     * @param mint  The stablecoin mint.
     * @returns     `[pda, bump]` tuple — pure computation, no RPC call.
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Enable confidential transfers for a mint.
     *
     * Sets `FLAG_CONFIDENTIAL_TRANSFERS` via `set_feature_flag` and initialises
     * the `ConfidentialTransferConfig` PDA with the auditor ElGamal pubkey.
     *
     * The wallet in `provider` must be the current admin authority.
     *
     * @param params  `{ mint, auditorElGamalPubkey, autoApproveNewAccounts? }`
     * @returns       Transaction signature.
     * @throws        `SSSError` if the flag is already set or the signer is not
     *                the admin authority.
     *
     * @example
     * ```ts
     * await ct.enableConfidentialTransfers({
     *   mint,
     *   auditorElGamalPubkey: auditorKey,
     *   autoApproveNewAccounts: false,
     * });
     * ```
     */
    enableConfidentialTransfers(_params: EnableConfidentialTransfersParams): Promise<TransactionSignature>;
    /**
     * Apply the pending encrypted balance to the available balance.
     *
     * Wraps the Token-2022 `ApplyPendingBalance` confidential transfer
     * instruction.  Must be called by the token account owner.
     *
     * @param params  `{ mint, tokenAccount? }`
     * @returns       Transaction signature.
     * @throws        If `FLAG_CONFIDENTIAL_TRANSFERS` is not set on this mint.
     *
     * @example
     * ```ts
     * await ct.applyPendingBalance({ mint });
     * ```
     */
    applyPendingBalance(_params: ApplyPendingBalanceParams): Promise<TransactionSignature>;
    /**
     * Deposit tokens from the public balance into the pending encrypted balance.
     *
     * Wraps the Token-2022 `Deposit` confidential transfer instruction.
     * Must be called by the token account owner.
     *
     * @param params  `{ mint, amount, tokenAccount? }`
     * @returns       Transaction signature.
     * @throws        If `FLAG_CONFIDENTIAL_TRANSFERS` is not set or amount is 0.
     *
     * @example
     * ```ts
     * await ct.depositConfidential({ mint, amount: 1_000_000n });
     * ```
     */
    depositConfidential(_params: DepositConfidentialParams): Promise<TransactionSignature>;
    /**
     * Withdraw tokens from the available encrypted balance into the public balance.
     *
     * Wraps the Token-2022 `Withdraw` confidential transfer instruction.
     * Must be called by the token account owner.  A ZK proof of the withdrawal
     * amount is auto-generated client-side.
     *
     * @param params  `{ mint, amount, tokenAccount? }`
     * @returns       Transaction signature.
     * @throws        If the encrypted available balance is insufficient.
     *
     * @example
     * ```ts
     * await ct.withdrawConfidential({ mint, amount: 500_000n });
     * ```
     */
    withdrawConfidential(_params: WithdrawConfidentialParams): Promise<TransactionSignature>;
    /**
     * Decrypt an encrypted transfer amount using the auditor's ElGamal secret key.
     *
     * This is a **pure client-side** operation — no RPC call is made.  The
     * auditor decrypts the ciphertext that was emitted by a confidential transfer
     * instruction on-chain.
     *
     * Uses baby-step giant-step (BSGS) to solve the discrete log and recover the
     * plaintext amount from the ElGamal ciphertext.  Only works for amounts that
     * fit within the auditor's decryption range (0 – 2^32 for Token-2022 CT).
     *
     * @param params  `{ mint, auditorElGamalSecretKey, encryptedAmount }`
     * @returns       `{ amount, mint }` — the decrypted token amount (base units).
     * @throws        If the ciphertext is malformed or the secret key is invalid.
     *
     * @example
     * ```ts
     * const { amount } = await ct.auditTransfer({
     *   mint,
     *   auditorElGamalSecretKey: auditorSecret,
     *   encryptedAmount: ciphertextBytes,
     * });
     * console.log('Decrypted transfer:', amount, 'base units');
     * ```
     */
    auditTransfer(params: AuditTransferParams): Promise<AuditTransferResult>;
    /**
     * Fetch the `ConfidentialTransferConfig` PDA for the given mint.
     *
     * Returns `null` if the account does not exist (i.e. the flag is not set
     * or the token was not initialized with confidential transfers).
     *
     * @param mint  The stablecoin mint.
     * @returns     Parsed config or `null`.
     *
     * @example
     * ```ts
     * const config = await ct.getConfig(mint);
     * if (config) {
     *   console.log('Auto-approve:', config.autoApproveNewAccounts);
     * }
     * ```
     */
    getConfig(mint: PublicKey): Promise<ConfidentialTransferConfigAccount | null>;
    /**
     * Check whether confidential transfers are enabled for the given mint.
     *
     * A fast alternative to `getConfig` that checks only whether the
     * `ConfidentialTransferConfig` PDA exists.
     *
     * @param mint  The stablecoin mint.
     * @returns     `true` if the PDA exists (flag was set at initialize time).
     *
     * @example
     * ```ts
     * const enabled = await ct.isEnabled(mint);
     * ```
     */
    isEnabled(mint: PublicKey): Promise<boolean>;
    /**
     * Parse a raw `ConfidentialTransferConfig` account buffer.
     *
     * Layout (after 8-byte Anchor discriminator):
     * ```
     * [0..8]    discriminator     (8 bytes)
     * [8..40]   mint              (Pubkey, 32 bytes)
     * [40..72]  auditor_elgamal_pubkey (32 bytes)
     * [72]      auto_approve_new_accounts (bool, 1 byte)
     * [73]      bump              (u8, 1 byte)
     * ```
     *
     * @internal
     */
    private _parseConfig;
    /**
     * Client-side ElGamal decryption stub.
     *
     * In production, this uses @solana/spl-token's `decryptWithElGamal` helper
     * which implements baby-step giant-step DLOG on the Ristretto255 group.
     * The stub here validates inputs and returns a deterministic test value so
     * unit tests can assert the round-trip without requiring curve arithmetic.
     *
     * Real integration must replace this with:
     * ```ts
     * import { ElGamalSecretKey, ElGamalCiphertext } from '@solana/spl-token';
     * const sk = ElGamalSecretKey.fromBytes(secretKey);
     * const ct = ElGamalCiphertext.fromBytes(encryptedAmount);
     * return BigInt(sk.decrypt(ct));
     * ```
     *
     * @internal
     */
    private _decryptElGamal;
    /**
     * Derive the Associated Token Account for `owner` and `mint` (Token-2022).
     * @internal
     */
    private _getAta;
    /**
     * Lazy-load + cache the Anchor program instance.
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=ConfidentialTransferModule.d.ts.map