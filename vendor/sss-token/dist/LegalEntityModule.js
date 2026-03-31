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
exports.LegalEntityModule = exports.FLAG_LEGAL_REGISTRY = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the Legal Entity Registry feature.
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, the issuer's
 * legal entity has been registered on-chain.
 *
 * Matches `FLAG_LEGAL_REGISTRY` in the Anchor program.
 */
exports.FLAG_LEGAL_REGISTRY = 1n << 5n; // 0x20
// ─── LegalEntityModule ────────────────────────────────────────────────────────
/**
 * LegalEntityModule — SDK client for the SSS Legal Entity Registry.
 *
 * Wraps `register_legal_entity`, `update_legal_entity`, and
 * `attest_legal_entity` Anchor instructions.  Also provides a
 * `fetchIssuerRegistry` helper to read on-chain state.
 *
 * ## Workflow
 * 1. Authority calls `registerLegalEntity` to create the `IssuerRegistry` PDA
 *    and enable `FLAG_LEGAL_REGISTRY` on the stablecoin config.
 * 2. Optionally, the authority calls `updateLegalEntity` to amend the record
 *    (this resets the `attested` flag).
 * 3. The designated attestor calls `attestLegalEntity` to co-sign, setting
 *    `attested = true`.
 *
 * @example
 * ```ts
 * import { LegalEntityModule } from '@sss/sdk';
 * import * as crypto from 'crypto';
 *
 * const le = new LegalEntityModule(provider, programId);
 *
 * const legalEntityHash = Array.from(crypto.createHash('sha256').update('Acme Corp').digest());
 * const registrationNumberHash = Array.from(crypto.createHash('sha256').update('REG-12345').digest());
 * const jurisdiction = [0x55, 0x53, 0x00, 0x00]; // US
 *
 * // 1. Authority registers the legal entity
 * await le.registerLegalEntity({
 *   mint,
 *   legalEntityHash,
 *   jurisdiction,
 *   registrationNumberHash,
 *   attestor: attestorPublicKey,
 *   expirySlot: BigInt(0),
 * });
 *
 * // 2. Attestor co-signs
 * await le.attestLegalEntity(mint);
 *
 * // 3. Inspect on-chain state
 * const registry = await le.fetchIssuerRegistry(mint);
 * console.log(registry?.attested); // true
 * ```
 */
class LegalEntityModule {
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider, programId) {
        // ─── Internals ───────────────────────────────────────────────────────────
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
     *
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([LegalEntityModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `IssuerRegistry` PDA for the given mint.
     *
     * Seeds: `[b"issuer_registry", config]`
     */
    getIssuerRegistryPda(mint) {
        const [config] = this.getConfigPda(mint);
        return web3_js_1.PublicKey.findProgramAddressSync([LegalEntityModule.ISSUER_REGISTRY_SEED, config.toBuffer()], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Register the issuer's legal entity on-chain.
     *
     * Calls `register_legal_entity` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.  Creates the `IssuerRegistry` PDA and enables
     * `FLAG_LEGAL_REGISTRY`.
     *
     * @param params  Registration parameters.
     * @returns       Transaction signature.
     */
    async registerLegalEntity(params) {
        const { mint, legalEntityHash, jurisdiction, registrationNumberHash, attestor, expirySlot } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [issuerRegistry] = this.getIssuerRegistryPda(mint);
        return program.methods
            .registerLegalEntity(Array.from(legalEntityHash), Array.from(jurisdiction), Array.from(registrationNumberHash), attestor, new anchor_1.BN(expirySlot.toString()))
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            issuerRegistry,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Update the legal entity record (resets attestation).
     *
     * Calls `update_legal_entity` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.  After an update, the attestor must re-attest.
     *
     * @param params  Updated registration parameters.
     * @returns       Transaction signature.
     */
    async updateLegalEntity(params) {
        const { mint, legalEntityHash, jurisdiction, registrationNumberHash, attestor, expirySlot } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [issuerRegistry] = this.getIssuerRegistryPda(mint);
        return program.methods
            .updateLegalEntity(Array.from(legalEntityHash), Array.from(jurisdiction), Array.from(registrationNumberHash), attestor, new anchor_1.BN(expirySlot.toString()))
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            issuerRegistry,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Attestor co-signs the `IssuerRegistry`, marking it as attested.
     *
     * Calls `attest_legal_entity` on the SSS token program.
     * The wallet in `provider` must match the `attestor` field stored in the
     * `IssuerRegistry` PDA.
     *
     * @param mint  The stablecoin mint.
     * @returns     Transaction signature.
     */
    async attestLegalEntity(mint) {
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [issuerRegistry] = this.getIssuerRegistryPda(mint);
        return program.methods
            .attestLegalEntity()
            .accounts({
            attestor: this.provider.wallet.publicKey,
            config,
            issuerRegistry,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── Reads ───────────────────────────────────────────────────────────────
    /**
     * Fetch and decode the `IssuerRegistry` PDA from on-chain.
     *
     * Returns `null` if the account does not exist yet.
     *
     * @param mint  The stablecoin mint.
     */
    async fetchIssuerRegistry(mint) {
        const program = await this._loadProgram();
        const [pda] = this.getIssuerRegistryPda(mint);
        try {
            const raw = await program.account.issuerRegistry.fetch(pda);
            return {
                config: raw.config,
                legalEntityHash: raw.legalEntityHash,
                jurisdiction: raw.jurisdiction,
                registrationNumberHash: raw.registrationNumberHash,
                attestor: raw.attestor,
                expirySlot: BigInt(raw.expirySlot.toString()),
                attested: raw.attested,
            };
        }
        catch {
            return null;
        }
    }
    async _loadProgram() {
        if (this._program)
            return this._program;
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        this._program = new AnchorProgram({ ...idl, address: this.programId.toBase58() }, this.provider);
        return this._program;
    }
}
exports.LegalEntityModule = LegalEntityModule;
LegalEntityModule.CONFIG_SEED = Buffer.from('stablecoin-config');
LegalEntityModule.ISSUER_REGISTRY_SEED = Buffer.from('issuer_registry');
//# sourceMappingURL=LegalEntityModule.js.map