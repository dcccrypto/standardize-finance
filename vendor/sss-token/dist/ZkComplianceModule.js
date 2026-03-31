"use strict";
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
exports.ZkComplianceModule = exports.FLAG_ZK_COMPLIANCE = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the ZK Compliance feature (SSS-075 / SSS-076).
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, every transfer
 * requires the sender to hold a valid `VerificationRecord` PDA that has not
 * expired.
 *
 * Matches `FLAG_ZK_COMPLIANCE` in the Anchor program (bit 4 = 0x10).
 *
 * @example
 * ```ts
 * const active = await featureFlags.isFeatureFlagSet(mint, FLAG_ZK_COMPLIANCE);
 * ```
 */
exports.FLAG_ZK_COMPLIANCE = 1n << 4n; // 0x10
// ─── ZkComplianceModule ───────────────────────────────────────────────────────
/**
 * ZkComplianceModule — SDK client for the SSS ZK Compliance feature (SSS-076).
 *
 * Wraps `init_zk_compliance`, `submit_zk_proof`, and `close_verification_record`
 * Anchor instructions, and provides `executeCompliantTransfer` as a client-side
 * helper that performs a preflight check before dispatching a Token-2022 transfer.
 *
 * **ZK Compliance pattern**: call `submitZkProof` for users that have cleared
 * off-chain compliance checks. The resulting `VerificationRecord` PDA is
 * checked by the transfer hook on every transfer when `FLAG_ZK_COMPLIANCE` is set.
 * Records expire after `ttlSlots` and must be refreshed.
 *
 * @example
 * ```ts
 * import { ZkComplianceModule, FLAG_ZK_COMPLIANCE } from '@sss/sdk';
 *
 * const zk = new ZkComplianceModule(provider, programId);
 *
 * // Initialize (authority, SSS-2 only)
 * await zk.initZkCompliance({ mint, ttlSlots: 1500 });
 *
 * // Submit proof on behalf of a user (after off-chain verification)
 * await zk.submitZkProof({ mint, user: userPubkey });
 *
 * // Check if a record is still valid
 * const valid = await zk.isVerificationValid(mint, userPubkey);
 *
 * // Fetch the record details
 * const record = await zk.fetchVerificationRecord(mint, userPubkey);
 * ```
 */
class ZkComplianceModule {
    /**
     * @param provider   Anchor provider (wallet must be the admin authority to
     *                   call `initZkCompliance` or `closeVerificationRecord`).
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
    // ─── PDA helpers ─────────────────────────────────────────────────────────
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([ZkComplianceModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `ZkComplianceConfig` PDA for the given mint.
     * Seeds: `["zk-compliance-config", mint]`
     */
    getZkConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([ZkComplianceModule.ZK_CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `VerificationRecord` PDA for a specific (mint, user) pair.
     * Seeds: `["zk-verification", mint, user]`
     */
    getVerificationRecordPda(mint, user) {
        return web3_js_1.PublicKey.findProgramAddressSync([ZkComplianceModule.VERIFICATION_SEED, mint.toBuffer(), user.toBuffer()], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Initialize the `ZkComplianceConfig` PDA for a stablecoin mint.
     *
     * Atomically enables `FLAG_ZK_COMPLIANCE` on the `StablecoinConfig`.
     * Only valid for SSS-2 (compliant) stablecoins.
     * The wallet in `provider` must be the admin authority.
     *
     * @param params  `{ mint, ttlSlots }` — mint and optional TTL.
     * @returns       Transaction signature.
     * @throws        If the signer is not the admin authority, or mint is not SSS-2.
     */
    async initZkCompliance(params) {
        const { mint, ttlSlots = 0 } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [zkComplianceConfig] = this.getZkConfigPda(mint);
        return program.methods
            .initZkCompliance(new anchor_1.BN(ttlSlots), null)
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint,
            config,
            zkComplianceConfig,
            tokenProgram: (await Promise.resolve().then(() => __importStar(require('@solana/spl-token')))).TOKEN_2022_PROGRAM_ID,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Submit or refresh a ZK proof for a user.
     *
     * Creates or updates the `VerificationRecord` PDA with an expiry of
     * `currentSlot + ttlSlots`. In production, this should only be called
     * after the compliance oracle has verified the proof off-chain.
     *
     * Any wallet may call this instruction (user pays rent if creating).
     *
     * @param params  `{ mint, user }` — mint and optional user (defaults to wallet).
     * @returns       Transaction signature.
     */
    async submitZkProof(params) {
        const { mint } = params;
        const user = params.user ?? this.provider.wallet.publicKey;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [zkComplianceConfig] = this.getZkConfigPda(mint);
        const [verificationRecord] = this.getVerificationRecordPda(mint, user);
        return program.methods
            .submitZkProof()
            .accounts({
            user: user, // use the resolved user param, not hardcoded wallet
            mint,
            config,
            zkComplianceConfig,
            verificationRecord,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Close an expired `VerificationRecord` PDA, returning rent to authority.
     *
     * Fails if the record has not yet expired.
     * The wallet in `provider` must be the admin authority.
     *
     * @param params  `{ mint, recordOwner }` — mint and wallet whose record to close.
     * @returns       Transaction signature.
     */
    async closeVerificationRecord(params) {
        const { mint, recordOwner } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [verificationRecord] = this.getVerificationRecordPda(mint, recordOwner);
        return program.methods
            .closeVerificationRecord()
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint,
            config,
            recordOwner,
            verificationRecord,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Execute a compliant transfer via Token-2022's transfer-checked instruction.
     *
     * When `preflight` is enabled (default), checks the sender's
     * `VerificationRecord` client-side before sending — providing a cleaner
     * error than waiting for the transfer hook to reject the transaction.
     *
     * @param params  Transfer parameters including source, destination, and amount.
     * @returns       Transaction signature.
     * @throws        `SSSError` with code `ZK_RECORD_MISSING` or `ZK_RECORD_EXPIRED`
     *                if preflight fails.
     */
    async executeCompliantTransfer(params) {
        const { mint, source, destination, amount, preflight = true } = params;
        const senderWallet = this.provider.wallet.publicKey;
        if (preflight) {
            const valid = await this.isVerificationValid(mint, senderWallet);
            if (!valid) {
                throw new Error(`ZkCompliance: VerificationRecord for ${senderWallet.toBase58()} on mint ` +
                    `${mint.toBase58()} is missing or expired. Call submitZkProof first.`);
            }
        }
        const { transferChecked, getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID } = await Promise.resolve().then(() => __importStar(require('@solana/spl-token')));
        // Fetch decimals from mint account
        const mintInfo = await this.provider.connection.getAccountInfo(mint);
        if (!mintInfo)
            throw new Error(`Mint account not found: ${mint.toBase58()}`);
        // Token-2022 Mint layout: discriminator(1) + ...decimals at offset 44
        const decimals = mintInfo.data[44];
        // Pass amount as bigint directly — avoids Number() precision loss for large values.
        return transferChecked(this.provider.connection, this.provider.wallet.payer ?? this.provider.wallet, source, mint, destination, senderWallet, amount, decimals, [], { commitment: 'confirmed' }, TOKEN_2022_PROGRAM_ID);
    }
    // ─── Reads ───────────────────────────────────────────────────────────────
    /**
     * Check whether a user's `VerificationRecord` exists and has not expired.
     *
     * Reads the raw on-chain account and compares `expires_at_slot` to the
     * current slot. Returns `false` if the account does not exist.
     *
     * @param mint  The stablecoin mint.
     * @param user  The wallet to check.
     * @returns     `true` if the record exists and is not expired.
     */
    async isVerificationValid(mint, user) {
        const record = await this._fetchRawVerificationRecord(mint, user);
        if (!record)
            return false;
        const currentSlot = await this.provider.connection.getSlot('finalized');
        return currentSlot < record.expiresAtSlot;
    }
    /**
     * Fetch and decode a `VerificationRecord` account.
     *
     * Returns `null` if the account does not exist.
     *
     * @param mint  The stablecoin mint.
     * @param user  The wallet to look up.
     */
    async fetchVerificationRecord(mint, user) {
        return this._fetchRawVerificationRecord(mint, user);
    }
    /**
     * Fetch and decode a `ZkComplianceConfig` account.
     *
     * Returns `null` if the account has not been initialized.
     *
     * @param mint  The stablecoin mint.
     */
    async fetchZkConfig(mint) {
        const [pda] = this.getZkConfigPda(mint);
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        if (!accountInfo)
            return null;
        return this._decodeZkConfig(accountInfo.data);
    }
    /**
     * Read the slots-to-live setting from the on-chain `ZkComplianceConfig`.
     * Returns `null` if the config has not been initialized.
     *
     * @param mint  The stablecoin mint.
     */
    async getTtlSlots(mint) {
        const config = await this.fetchZkConfig(mint);
        return config?.ttlSlots ?? null;
    }
    // ─── Internals ───────────────────────────────────────────────────────────
    /**
     * Parse a `VerificationRecord` from raw account data.
     *
     * Layout (Borsh, after 8-byte Anchor discriminator):
     * ```
     * [0..8]   discriminator  (8 bytes)
     * [8..40]  sss_mint       (Pubkey, 32 bytes)
     * [40..72] user           (Pubkey, 32 bytes)
     * [72..80] expires_at_slot (u64 LE, 8 bytes)
     * [80]     bump           (u8, 1 byte)
     * ```
     * @internal
     */
    _decodeVerificationRecord(data) {
        const sssMint = new web3_js_1.PublicKey(data.subarray(8, 40));
        const user = new web3_js_1.PublicKey(data.subarray(40, 72));
        const expiresAtSlot = data.readBigUInt64LE(72);
        const bump = data[80];
        return { sssMint, user, expiresAtSlot, bump };
    }
    /**
     * Parse a `ZkComplianceConfig` from raw account data.
     *
     * Layout (Borsh, after 8-byte Anchor discriminator):
     * ```
     * [0..8]   discriminator  (8 bytes)
     * [8..40]  sss_mint       (Pubkey, 32 bytes)
     * [40..48] ttl_slots      (u64 LE, 8 bytes)
     * [48]     bump           (u8, 1 byte)
     * ```
     * @internal
     */
    _decodeZkConfig(data) {
        const sssMint = new web3_js_1.PublicKey(data.subarray(8, 40));
        const ttlSlots = data.readBigUInt64LE(40);
        const bump = data[48];
        return { sssMint, ttlSlots, bump };
    }
    /**
     * Fetch and decode a VerificationRecord from on-chain, or return null.
     * @internal
     */
    async _fetchRawVerificationRecord(mint, user) {
        const [pda] = this.getVerificationRecordPda(mint, user);
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        if (!accountInfo || accountInfo.data.length < 81)
            return null;
        return this._decodeVerificationRecord(accountInfo.data);
    }
    async _loadProgram() {
        if (this._program)
            return this._program;
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        // Override IDL-embedded address with the constructor programId so custom
        // deployments (e.g. devnet custom address) work without IDL edits.
        this._program = new AnchorProgram({ ...idl, address: this.programId.toBase58() }, this.provider);
        return this._program;
    }
}
exports.ZkComplianceModule = ZkComplianceModule;
ZkComplianceModule.CONFIG_SEED = Buffer.from('stablecoin-config');
ZkComplianceModule.ZK_CONFIG_SEED = Buffer.from('zk-compliance-config');
ZkComplianceModule.VERIFICATION_SEED = Buffer.from('zk-verification');
//# sourceMappingURL=ZkComplianceModule.js.map