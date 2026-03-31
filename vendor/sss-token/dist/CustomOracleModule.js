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
exports.CustomOracleModule = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
// ─── CustomOracleModule ───────────────────────────────────────────────────────
/**
 * CustomOracleModule — SDK client for the SSS custom oracle system (SSS-119).
 *
 * Wraps `init_custom_price_feed`, `update_custom_price`, and
 * `set_oracle_config` Anchor instructions.
 *
 * ## Workflow
 * 1. Authority calls `initCustomPriceFeed` to create the `CustomPriceFeed` PDA.
 * 2. Authority calls `setOracleConfig` to configure the stablecoin to use
 *    oracle type 2 (Custom) and point at the `CustomPriceFeed` PDA.
 * 3. Authority calls `updateCustomPrice` to publish new price data.
 *
 * @example
 * ```ts
 * import { CustomOracleModule } from '@sss/sdk';
 *
 * const oracle = new CustomOracleModule(provider, programId);
 *
 * // 1. Initialise feed
 * await oracle.initCustomPriceFeed({ mint });
 *
 * // 2. Set oracle config to custom (type=2)
 * const [feedPda] = oracle.getCustomPriceFeedPda(mint);
 * await oracle.setOracleConfig({ mint, oracleType: 2, oracleFeed: feedPda });
 *
 * // 3. Publish price
 * await oracle.updateCustomPrice({ mint, price: 100_000_000n, expo: -8, conf: 50_000n });
 * ```
 */
class CustomOracleModule {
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
        return web3_js_1.PublicKey.findProgramAddressSync([CustomOracleModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `CustomPriceFeed` PDA for the given mint.
     *
     * Seeds: `[b"custom-price-feed", sss_mint]`
     */
    getCustomPriceFeedPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([CustomOracleModule.CUSTOM_PRICE_FEED_SEED, mint.toBuffer()], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Initialise the `CustomPriceFeed` PDA for the given stablecoin mint.
     *
     * Calls `init_custom_price_feed` on the SSS token program.
     * Authority-only. Preset-3 (oracle_type=2) stablecoins only.
     * Must be called before `updateCustomPrice` or CDP borrows with oracle_type=2.
     *
     * @param params  `{ mint }`
     * @returns       Transaction signature.
     */
    async initCustomPriceFeed(params) {
        const { mint } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [customPriceFeed] = this.getCustomPriceFeedPda(mint);
        return program.methods
            .initCustomPriceFeed()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            customPriceFeed,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Publish a new price to the `CustomPriceFeed` PDA.
     *
     * Calls `update_custom_price` on the SSS token program.
     * Authority-only. `price` must be > 0; `expo` is the price exponent (e.g. -8).
     *
     * @param params  `{ mint, price, expo, conf }`
     * @returns       Transaction signature.
     */
    async updateCustomPrice(params) {
        const { mint, price, expo, conf } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [customPriceFeed] = this.getCustomPriceFeedPda(mint);
        return program.methods
            .updateCustomPrice(new anchor_1.BN(price.toString()), expo, new anchor_1.BN(conf.toString()))
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            customPriceFeed,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Set the oracle type and feed address on a `StablecoinConfig`.
     *
     * Calls `set_oracle_config` on the SSS token program.
     * Authority-only. Requires timelock when `admin_timelock_delay > 0`.
     *
     * @param params  `{ mint, oracleType, oracleFeed }`
     * @returns       Transaction signature.
     */
    async setOracleConfig(params) {
        const { mint, oracleType, oracleFeed } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        return program.methods
            .setOracleConfig(oracleType, oracleFeed)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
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
exports.CustomOracleModule = CustomOracleModule;
CustomOracleModule.CONFIG_SEED = Buffer.from('stablecoin-config');
CustomOracleModule.CUSTOM_PRICE_FEED_SEED = Buffer.from('custom-price-feed');
//# sourceMappingURL=CustomOracleModule.js.map