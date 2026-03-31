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
exports.YieldCollateralModule = exports.FLAG_YIELD_COLLATERAL = void 0;
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
// ─── Constants ────────────────────────────────────────────────────────────────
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
exports.FLAG_YIELD_COLLATERAL = 1n << 3n; // 0x08
// ─── YieldCollateralModule ────────────────────────────────────────────────────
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
class YieldCollateralModule {
    /**
     * @param provider   Anchor provider (wallet must be the admin authority).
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
        return web3_js_1.PublicKey.findProgramAddressSync([YieldCollateralModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `YieldCollateralConfig` PDA for the given mint.
     *
     * This is initialized by `initYieldCollateral` and stores the whitelist.
     */
    getYieldCollateralConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([YieldCollateralModule.YIELD_COLLATERAL_SEED, mint.toBuffer()], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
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
    async initYieldCollateral(params) {
        const { mint, initialMints = [] } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [yieldCollateralConfig] = this.getYieldCollateralConfigPda(mint);
        return program.methods
            .initYieldCollateral(initialMints)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint,
            yieldCollateralConfig,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            systemProgram: web3_js_1.SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Add a yield-bearing token mint to the collateral whitelist.
     *
     * @param params  `{ mint, collateralMint }` — stablecoin mint and collateral mint to add.
     * @returns       Transaction signature.
     * @throws        If whitelist is full (max 10) or authority is not admin.
     */
    async addCollateralMint(params) {
        const { mint, collateralMint } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [yieldCollateralConfig] = this.getYieldCollateralConfigPda(mint);
        return program.methods
            .addYieldCollateralMint(collateralMint)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint,
            yieldCollateralConfig,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Remove a yield-bearing token mint from the collateral whitelist.
     *
     * @param params  `{ mint, collateralMint }` — stablecoin mint and collateral mint to remove.
     * @returns       Transaction signature.
     * @throws        If the collateral mint is not in the whitelist.
     */
    async removeCollateralMint(params) {
        const { mint, collateralMint } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [yieldCollateralConfig] = this.getYieldCollateralConfigPda(mint);
        return program.methods
            .removeYieldCollateralMint(collateralMint)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint,
            yieldCollateralConfig,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── Reads ───────────────────────────────────────────────────────────────
    /**
     * Check whether yield-bearing collateral is currently active for the given mint.
     *
     * Reads `StablecoinConfig.feature_flags` from raw on-chain account data.
     *
     * @param mint  The stablecoin mint to inspect.
     * @returns     `true` if FLAG_YIELD_COLLATERAL (bit 3) is set.
     */
    async isActive(mint) {
        const [pda] = this.getConfigPda(mint);
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        if (!accountInfo)
            return false;
        const flags = this._readFeatureFlags(accountInfo.data);
        return (flags & exports.FLAG_YIELD_COLLATERAL) !== 0n;
    }
    /**
     * Fetch the current whitelist of yield-bearing collateral mints.
     *
     * Uses the Anchor program's account fetcher to decode `YieldCollateralConfig`.
     *
     * @param mint  The stablecoin mint to fetch the whitelist for.
     * @returns     Array of whitelisted collateral `PublicKey`s (empty if not initialized).
     */
    async getWhitelistedMints(mint) {
        const program = await this._loadProgram();
        const [yieldCollateralConfig] = this.getYieldCollateralConfigPda(mint);
        try {
            const account = await program.account.yieldCollateralConfig.fetch(yieldCollateralConfig);
            return (account.whitelistedMints ?? []);
        }
        catch {
            return [];
        }
    }
    // ─── Internals ───────────────────────────────────────────────────────────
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
    _readFeatureFlags(data) {
        const OFFSET = 8 + 5 * 32 + 1; // 169
        if (data.length < OFFSET + 8)
            return 0n;
        return data.readBigUInt64LE(OFFSET);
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
exports.YieldCollateralModule = YieldCollateralModule;
YieldCollateralModule.CONFIG_SEED = Buffer.from('stablecoin-config');
YieldCollateralModule.YIELD_COLLATERAL_SEED = Buffer.from('yield-collateral');
//# sourceMappingURL=YieldCollateralModule.js.map