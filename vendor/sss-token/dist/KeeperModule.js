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
exports.KeeperModule = void 0;
const web3_js_1 = require("@solana/web3.js");
// ─── KeeperModule ─────────────────────────────────────────────────────────────
/**
 * KeeperModule — SDK client for keeper whitelist and config migration
 * operations on the SSS token program (BUG-015, SSS-122).
 *
 * Wraps `add_authorized_keeper`, `remove_authorized_keeper`, and
 * `migrate_config` Anchor instructions.
 *
 * ## Keeper Whitelist (BUG-015)
 * The stability-fee keeper whitelist controls which pubkeys are authorised
 * to call keeper-gated instructions (e.g. collect stability fee).
 *
 * ## Config Migration (SSS-122)
 * `migrateConfig` migrates a `StablecoinConfig` PDA from v0 → current schema.
 * The call is idempotent — safe to call on already-migrated configs. Required
 * before `mint`/`burn`/`redeem` on configs created by a pre-SSS-122 build.
 *
 * @example
 * ```ts
 * import { KeeperModule } from '@sss/sdk';
 *
 * const keeper = new KeeperModule(provider, programId);
 *
 * // Add a keeper to the whitelist
 * await keeper.addAuthorizedKeeper({ mint, keeper: keeperPubkey });
 *
 * // Remove a keeper
 * await keeper.removeAuthorizedKeeper({ mint, keeper: keeperPubkey });
 *
 * // Migrate a legacy config
 * await keeper.migrateConfig({ mint });
 * ```
 */
class KeeperModule {
    /**
     * @param provider   Anchor provider (wallet must be the stablecoin authority).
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
        return web3_js_1.PublicKey.findProgramAddressSync([KeeperModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Add a keeper pubkey to the stability-fee keeper whitelist.
     *
     * Calls `add_authorized_keeper` on the SSS token program (BUG-015).
     * Authority-only.
     *
     * @param params  `{ mint, keeper }`
     * @returns       Transaction signature.
     */
    async addAuthorizedKeeper(params) {
        const { mint, keeper } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        return program.methods
            .addAuthorizedKeeper(keeper)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Remove a keeper pubkey from the stability-fee keeper whitelist.
     *
     * Calls `remove_authorized_keeper` on the SSS token program (BUG-015).
     * Authority-only.
     *
     * @param params  `{ mint, keeper }`
     * @returns       Transaction signature.
     */
    async removeAuthorizedKeeper(params) {
        const { mint, keeper } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        return program.methods
            .removeAuthorizedKeeper(keeper)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Migrate a `StablecoinConfig` PDA from v0 → current schema (SSS-122).
     *
     * Idempotent — safe to call on already-migrated configs.
     * Required before `mint`/`burn`/`redeem` on configs created by a
     * pre-SSS-122 build.
     *
     * Only the stablecoin authority may trigger migration.
     *
     * @param params  `{ mint }`
     * @returns       Transaction signature.
     */
    async migrateConfig(params) {
        const { mint } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        return program.methods
            .migrateConfig()
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint,
            config,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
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
exports.KeeperModule = KeeperModule;
KeeperModule.CONFIG_SEED = Buffer.from('stablecoin-config');
//# sourceMappingURL=KeeperModule.js.map