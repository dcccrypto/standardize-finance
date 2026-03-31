"use strict";
/**
 * SSS-056 — Direction 3: CPI Composability SDK Module
 *
 * TypeScript wrapper for the on-chain CPI Composability Standard (SSS-055).
 *
 * External programs that want to mint/burn SSS tokens via CPI should use
 * the standardized `cpi_mint` / `cpi_burn` entrypoints instead of the raw
 * `mint` / `burn` instructions. These entrypoints gate on an `InterfaceVersion`
 * PDA — callers pin to a known version and receive an explicit error if the
 * interface is deprecated or mismatched.
 *
 * This module provides:
 *  - `CpiModule` — wraps `cpi_mint`, `cpi_burn`, `init_interface_version`,
 *    `update_interface_version` instructions via Anchor.
 *  - `getInterfaceVersionPda` — derive the PDA off-chain.
 *  - `fetchInterfaceVersion` — read current version + active flag.
 *  - `isSssProgramCompatible` — convenience check for callers before CPI.
 *
 * @example
 * ```ts
 * const cpi = new CpiModule(provider, mint);
 *
 * // One-time setup (authority only)
 * await cpi.initInterfaceVersion();
 *
 * // External program issuing a CPI mint
 * await cpi.cpiMint({ amount: 1_000_000n, recipient: userTokenAccount });
 *
 * // Check compatibility before constructing a CPI call
 * const ok = await cpi.isSssProgramCompatible(connection);
 * ```
 */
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
exports.CpiModule = exports.CURRENT_INTERFACE_VERSION = void 0;
exports.getInterfaceVersionPda = getInterfaceVersionPda;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
const SolanaStablecoin_1 = require("./SolanaStablecoin");
// ─── Seeds ────────────────────────────────────────────────────────────────────
const INTERFACE_VERSION_SEED = Buffer.from('interface-version');
const STABLECOIN_CONFIG_SEED = Buffer.from('stablecoin-config');
const MINTER_INFO_SEED = Buffer.from('minter-info');
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * The current CPI interface version for the SSS program (SSS-055).
 * Pass this as `requiredVersion` to `cpiMint` / `cpiBurn` unless you
 * intentionally want to test version-mismatch error paths.
 */
exports.CURRENT_INTERFACE_VERSION = 1;
// ─── PDA Helpers ──────────────────────────────────────────────────────────────
/**
 * Derive the `InterfaceVersion` PDA for a given SSS mint.
 *
 * Seeds: `["interface-version", mint]`
 *
 * @param mint      - The SSS stablecoin mint
 * @param programId - The SSS token program (defaults to mainnet/devnet address)
 * @returns `[pda, bump]`
 */
function getInterfaceVersionPda(mint, programId = SolanaStablecoin_1.SSS_TOKEN_PROGRAM_ID) {
    return web3_js_1.PublicKey.findProgramAddressSync([INTERFACE_VERSION_SEED, mint.toBuffer()], programId);
}
/**
 * Derive the `StablecoinConfig` PDA for a given SSS mint.
 * @internal
 */
function getConfigPda(mint, programId) {
    const [pda] = web3_js_1.PublicKey.findProgramAddressSync([STABLECOIN_CONFIG_SEED, mint.toBuffer()], programId);
    return pda;
}
/**
 * Derive the `MinterInfo` PDA for a given (config, minter) pair.
 * @internal
 */
function getMinterInfoPda(configPda, minter, programId) {
    const [pda] = web3_js_1.PublicKey.findProgramAddressSync([MINTER_INFO_SEED, configPda.toBuffer(), minter.toBuffer()], programId);
    return pda;
}
// ─── CpiModule ────────────────────────────────────────────────────────────────
/**
 * SDK module for the Direction 3 CPI Composability Standard (SSS-056).
 *
 * Wraps the four on-chain CPI instructions:
 *  - `init_interface_version`   — one-time authority setup
 *  - `update_interface_version` — bump version or deprecate
 *  - `cpi_mint`                 — standardized mint entrypoint
 *  - `cpi_burn`                 — standardized burn entrypoint
 *
 * Also exposes `fetchInterfaceVersion` and `isSssProgramCompatible` for
 * off-chain compatibility checking before constructing CPI calls.
 */
class CpiModule {
    constructor(provider, mint, programId = SolanaStablecoin_1.SSS_TOKEN_PROGRAM_ID) {
        this._program = null;
        this.provider = provider;
        this.mint = mint;
        this.programId = programId;
    }
    // ─── Internal ─────────────────────────────────────────────────────────────
    async _loadProgram() {
        if (this._program)
            return this._program;
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        this._program = new anchor_1.Program({ ...idl, address: this.programId.toBase58() }, this.provider);
        return this._program;
    }
    // ─── PDA Utilities ────────────────────────────────────────────────────────
    /**
     * Derive the `InterfaceVersion` PDA for this module's mint.
     */
    getInterfaceVersionPda() {
        return getInterfaceVersionPda(this.mint, this.programId);
    }
    /**
     * Derive the `StablecoinConfig` PDA for this module's mint.
     */
    getConfigPda() {
        return getConfigPda(this.mint, this.programId);
    }
    /**
     * Derive the `MinterInfo` PDA for the current provider wallet (or a given minter).
     */
    getMinterInfoPda(minter) {
        const minterKey = minter ?? this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.mint, this.programId);
        return getMinterInfoPda(configPda, minterKey, this.programId);
    }
    // ─── fetchInterfaceVersion ────────────────────────────────────────────────
    /**
     * Fetch and decode the on-chain `InterfaceVersion` PDA.
     *
     * Returns `null` if the PDA has not been initialized yet (stablecoin
     * authority has not called `initInterfaceVersion`).
     *
     * @param connection - Solana connection
     */
    async fetchInterfaceVersion(connection) {
        const program = await this._loadProgram();
        const [ivPda] = this.getInterfaceVersionPda();
        try {
            const account = await program.account.interfaceVersion.fetch(ivPda);
            return {
                mint: account.mint,
                version: account.version,
                active: account.active,
                namespace: account.namespace,
                bump: account.bump,
            };
        }
        catch {
            return null;
        }
    }
    // ─── isSssProgramCompatible ───────────────────────────────────────────────
    /**
     * Convenience helper: check if the on-chain SSS program is compatible with
     * the calling client before building a CPI.
     *
     * Returns `true` if:
     *  1. The `InterfaceVersion` PDA exists
     *  2. `active` is `true` (interface not deprecated)
     *  3. `version` matches `expectedVersion` (defaults to `CURRENT_INTERFACE_VERSION`)
     *
     * @param connection      - Solana connection
     * @param expectedVersion - Version the caller was built against (default: 1)
     */
    async isSssProgramCompatible(connection, expectedVersion = exports.CURRENT_INTERFACE_VERSION) {
        const iv = await this.fetchInterfaceVersion(connection);
        if (!iv)
            return false;
        return iv.active && iv.version === expectedVersion;
    }
    // ─── initInterfaceVersion ─────────────────────────────────────────────────
    /**
     * One-time initialization of the `InterfaceVersion` PDA for this mint.
     *
     * **Authority only.** Must be called by the stablecoin authority before
     * external programs can use `cpiMint` or `cpiBurn`.
     *
     * Sets `version = 1`, `active = true`, and records the interface namespace.
     */
    async initInterfaceVersion() {
        const program = await this._loadProgram();
        const authority = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.mint, this.programId);
        const [ivPda] = this.getInterfaceVersionPda();
        return program.methods
            .initInterfaceVersion()
            .accounts({
            authority,
            config: configPda,
            mint: this.mint,
            interfaceVersion: ivPda,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── updateInterfaceVersion ───────────────────────────────────────────────
    /**
     * Update the on-chain `InterfaceVersion` PDA.
     *
     * **Authority only.** Use to:
     *  - Bump the version after a breaking interface change (`newVersion`)
     *  - Deprecate the interface (`active: false`) when migrating to a new program
     *
     * @param params - Fields to update; omit a field to leave it unchanged
     */
    async updateInterfaceVersion(params) {
        const program = await this._loadProgram();
        const authority = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.mint, this.programId);
        const [ivPda] = this.getInterfaceVersionPda();
        const newVersion = params.newVersion !== undefined ? params.newVersion : null;
        const active = params.active !== undefined ? params.active : null;
        return program.methods
            .updateInterfaceVersion(newVersion, active)
            .accounts({
            authority,
            config: configPda,
            interfaceVersion: ivPda,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── cpiMint ─────────────────────────────────────────────────────────────
    /**
     * Call the standardized `cpi_mint` entrypoint.
     *
     * Validates the `InterfaceVersion` PDA on-chain before minting.
     * The caller (provider wallet) must be a registered minter with sufficient cap.
     *
     * @param params - Mint parameters including `amount`, `recipient`, and optional `requiredVersion`
     *
     * @throws If the interface is deprecated, version mismatched, or the minter is unauthorized.
     *
     * @example
     * ```ts
     * const sig = await cpi.cpiMint({
     *   amount: 1_000_000n,
     *   recipient: userTokenAccount,
     * });
     * ```
     */
    async cpiMint(params) {
        const program = await this._loadProgram();
        const minter = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.mint, this.programId);
        const minterInfoPda = getMinterInfoPda(configPda, minter, this.programId);
        const [ivPda] = this.getInterfaceVersionPda();
        const tokenProgram = params.tokenProgram ?? spl_token_1.TOKEN_2022_PROGRAM_ID;
        const requiredVersion = params.requiredVersion ?? exports.CURRENT_INTERFACE_VERSION;
        return program.methods
            .cpiMint(new anchor_1.BN(params.amount.toString()), requiredVersion)
            .accounts({
            minter,
            config: configPda,
            minterInfo: minterInfoPda,
            mint: this.mint,
            recipientTokenAccount: params.recipient,
            interfaceVersion: ivPda,
            tokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── cpiBurn ──────────────────────────────────────────────────────────────
    /**
     * Call the standardized `cpi_burn` entrypoint.
     *
     * Validates the `InterfaceVersion` PDA on-chain before burning.
     * The caller (provider wallet) must be a registered minter.
     * The `source` token account must be owned by the minter.
     *
     * @param params - Burn parameters including `amount`, `source`, and optional `requiredVersion`
     *
     * @throws If the interface is deprecated, version mismatched, or the minter is unauthorized.
     *
     * @example
     * ```ts
     * const sig = await cpi.cpiBurn({
     *   amount: 500_000n,
     *   source: minterTokenAccount,
     * });
     * ```
     */
    async cpiBurn(params) {
        const program = await this._loadProgram();
        const minter = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.mint, this.programId);
        const minterInfoPda = getMinterInfoPda(configPda, minter, this.programId);
        const [ivPda] = this.getInterfaceVersionPda();
        const tokenProgram = params.tokenProgram ?? spl_token_1.TOKEN_2022_PROGRAM_ID;
        const requiredVersion = params.requiredVersion ?? exports.CURRENT_INTERFACE_VERSION;
        return program.methods
            .cpiBurn(new anchor_1.BN(params.amount.toString()), requiredVersion)
            .accounts({
            minter,
            config: configPda,
            minterInfo: minterInfoPda,
            mint: this.mint,
            sourceTokenAccount: params.source,
            interfaceVersion: ivPda,
            tokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
}
exports.CpiModule = CpiModule;
//# sourceMappingURL=CpiModule.js.map