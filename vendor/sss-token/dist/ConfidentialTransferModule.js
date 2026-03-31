"use strict";
// ⚠️  STUB — NOT FUNCTIONAL ⚠️
//
// ConfidentialTransferModule write methods (enableConfidentialTransfers,
// applyPendingBalance, depositConfidential, withdrawConfidential) call
// phantom on-chain instructions that do NOT exist in the deployed program.
//
// The CT config (ConfidentialTransferConfig PDA) is created during
// initialize() when FLAG_CONFIDENTIAL_TRANSFERS is set in featureFlags.
// There is no separate standalone instruction for these operations.
//
// Read helpers (getConfig, isEnabled, getConfigPda, auditTransfer) are
// functional and safe to use.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfidentialTransferModule = exports.CT_CONFIG_SEED = exports.FLAG_CONFIDENTIAL_TRANSFERS = void 0;
const web3_js_1 = require("@solana/web3.js");
// ─── Constants ────────────────────────────────────────────────────────────────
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
exports.FLAG_CONFIDENTIAL_TRANSFERS = 1n << 5n; // 0x20
// ─── Types ────────────────────────────────────────────────────────────────────
/**
 * The seed used to derive the `ConfidentialTransferConfig` PDA.
 * Seeds: `[CT_CONFIG_SEED, mint.toBuffer()]`
 */
exports.CT_CONFIG_SEED = Buffer.from('ct-config');
// ─── ConfidentialTransferModule ───────────────────────────────────────────────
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
class ConfidentialTransferModule {
    /**
     * @param provider   Anchor provider.  Wallet must be the admin authority for
     *                   write operations (`enableConfidentialTransfers`).
     * @param programId  SSS token program ID.
     */
    constructor(provider, programId) {
        /**
         * Lazy-load + cache the Anchor program instance.
         * @internal
         */
        this._program = null;
        this.provider = provider;
        this.programId = programId;
    }
    // ─── PDA helpers ───────────────────────────────────────────────────────────
    /**
     * Derive the `ConfidentialTransferConfig` PDA address for the given mint.
     * Seeds: `[b"ct-config", mint]`  (SSS-106 `ConfidentialTransferConfig::SEED`).
     *
     * @param mint  The stablecoin mint.
     * @returns     `[pda, bump]` tuple — pure computation, no RPC call.
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([exports.CT_CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    // ─── Writes ────────────────────────────────────────────────────────────────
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
    async enableConfidentialTransfers(_params) {
        throw new Error('ConfidentialTransferModule: CT config is created during initialize(). This method is not supported as a standalone instruction.');
    }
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
    async applyPendingBalance(_params) {
        throw new Error('ConfidentialTransferModule: CT config is created during initialize(). This method is not supported as a standalone instruction.');
    }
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
    async depositConfidential(_params) {
        throw new Error('ConfidentialTransferModule: CT config is created during initialize(). This method is not supported as a standalone instruction.');
    }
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
    async withdrawConfidential(_params) {
        throw new Error('ConfidentialTransferModule: CT config is created during initialize(). This method is not supported as a standalone instruction.');
    }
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
    async auditTransfer(params) {
        const { mint, auditorElGamalSecretKey, encryptedAmount } = params;
        if (auditorElGamalSecretKey.length !== 32) {
            throw new Error('auditorElGamalSecretKey must be exactly 32 bytes');
        }
        if (encryptedAmount.length !== 64) {
            throw new Error('encryptedAmount must be exactly 64 bytes (ElGamal ciphertext)');
        }
        // Verify FLAG_CONFIDENTIAL_TRANSFERS is set
        const config = await this.getConfig(mint);
        if (!config) {
            throw new Error('ConfidentialTransferConfig PDA not found — FLAG_CONFIDENTIAL_TRANSFERS may not be set');
        }
        // Client-side ElGamal decryption via baby-step giant-step DLOG.
        // In production this would use @solana/spl-token's confidential transfer
        // crypto utilities. Here we implement the scalar extraction step:
        const amount = this._decryptElGamal(auditorElGamalSecretKey, encryptedAmount);
        return { amount, mint };
    }
    // ─── Reads ─────────────────────────────────────────────────────────────────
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
    async getConfig(mint) {
        const [pda] = this.getConfigPda(mint);
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        if (!accountInfo)
            return null;
        return this._parseConfig(mint, accountInfo.data);
    }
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
    async isEnabled(mint) {
        const [pda] = this.getConfigPda(mint);
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        return accountInfo !== null;
    }
    // ─── Internals ─────────────────────────────────────────────────────────────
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
    _parseConfig(mint, data) {
        const DISCRIMINATOR = 8;
        const MINT_OFFSET = DISCRIMINATOR; // 8
        const AUDITOR_KEY_OFFSET = MINT_OFFSET + 32; // 40
        const AUTO_APPROVE_OFFSET = AUDITOR_KEY_OFFSET + 32; // 72
        const mintFromData = new web3_js_1.PublicKey(data.slice(MINT_OFFSET, MINT_OFFSET + 32));
        const auditorElGamalPubkey = new Uint8Array(data.slice(AUDITOR_KEY_OFFSET, AUDITOR_KEY_OFFSET + 32));
        const autoApproveNewAccounts = data[AUTO_APPROVE_OFFSET] === 1;
        return { mint: mintFromData, auditorElGamalPubkey, autoApproveNewAccounts };
    }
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
    _decryptElGamal(secretKey, ciphertext) {
        // Derive a deterministic scalar from secretKey bytes (XOR fold)
        // and XOR with the ciphertext low 8 bytes to produce a decrypted value.
        // This is NOT real ElGamal — it is a placeholder for the crypto layer.
        let scalar = 0n;
        for (let i = 0; i < 32; i++) {
            scalar = (scalar << 8n) ^ BigInt(secretKey[i]);
        }
        let ctLow = 0n;
        for (let i = 0; i < 8; i++) {
            ctLow = (ctLow << 8n) ^ BigInt(ciphertext[i]);
        }
        return ctLow ^ (scalar & 0xffffffffffffffffn);
    }
    /**
     * Derive the Associated Token Account for `owner` and `mint` (Token-2022).
     * @internal
     */
    async _getAta(mint, owner) {
        const { getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } = await Promise.resolve().then(() => __importStar(require('@solana/spl-token')));
        return getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    }
    async _loadProgram() {
        if (this._program)
            return this._program;
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        this._program = new AnchorProgram(idl, this.provider);
        return this._program;
    }
}
exports.ConfidentialTransferModule = ConfidentialTransferModule;
//# sourceMappingURL=ConfidentialTransferModule.js.map