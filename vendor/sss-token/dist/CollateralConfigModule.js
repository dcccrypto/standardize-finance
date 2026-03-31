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
exports.CollateralConfigModule = exports.COLLATERAL_CONFIG_SEED = void 0;
const web3_js_1 = require("@solana/web3.js");
// ─── Constants ────────────────────────────────────────────────────────────────
/** PDA seed for CollateralConfig accounts (SSS-098). */
exports.COLLATERAL_CONFIG_SEED = Buffer.from('collateral-config');
/** Stablecoin config PDA seed (mirrors on-chain). */
const STABLECOIN_CONFIG_SEED = Buffer.from('stablecoin-config');
// ─── CollateralConfigModule ───────────────────────────────────────────────────
/**
 * CollateralConfigModule — SDK client for the SSS per-collateral configuration
 * feature (SSS-098).
 *
 * Manages `CollateralConfig` PDAs that encode per-collateral LTV, liquidation
 * threshold/bonus, and deposit cap.  The CDP module reads these on every
 * deposit to enforce risk parameters and whitelist restrictions.
 *
 * **Preset restriction**: Only SSS-3 (reserve-backed) stablecoins support
 * per-collateral configuration. The on-chain program enforces `config.preset == 3`.
 *
 * @example
 * ```ts
 * import { CollateralConfigModule } from '@sss/sdk';
 *
 * const cc = new CollateralConfigModule(provider, programId);
 * await cc.registerCollateral({
 *   mint: sssMint,
 *   collateralMint: usdcMint,
 *   whitelisted: true,
 *   maxLtvBps: 7500,
 *   liquidationThresholdBps: 8000,
 *   liquidationBonusBps: 500,
 *   maxDepositCap: 0n,           // unlimited
 * });
 *
 * const config = await cc.getCollateralConfig(sssMint, usdcMint);
 * console.log(config?.maxLtvBps); // 7500
 * ```
 */
class CollateralConfigModule {
    constructor(provider, programId) {
        this.provider = provider;
        this.programId = programId;
        // ─── Internals ───────────────────────────────────────────────────────────
        /** @internal */
        this._program = null;
    }
    // ─── PDA derivation ─────────────────────────────────────────────────────
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     *
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([STABLECOIN_CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `CollateralConfig` PDA for a given stablecoin + collateral mint pair.
     *
     * Seeds: `[b"collateral-config", sssMint, collateralMint]`
     */
    getCollateralConfigPda(sssMint, collateralMint) {
        return web3_js_1.PublicKey.findProgramAddressSync([exports.COLLATERAL_CONFIG_SEED, sssMint.toBuffer(), collateralMint.toBuffer()], this.programId);
    }
    // ─── Transactions ────────────────────────────────────────────────────────
    /**
     * Register a new collateral mint for an SSS-3 stablecoin.
     *
     * Creates the `CollateralConfig` PDA on-chain. Caller must be the stablecoin
     * authority. Can only be called once per `(sssMint, collateralMint)` pair.
     *
     * @param params  Registration parameters including LTV and liquidation settings.
     * @returns       Transaction signature.
     */
    async registerCollateral(params) {
        const { mint, collateralMint, whitelisted, maxLtvBps, liquidationThresholdBps, liquidationBonusBps, maxDepositCap, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [collateralConfig] = this.getCollateralConfigPda(mint, collateralMint);
        const { BN } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        return program.methods
            .registerCollateral({
            whitelisted,
            maxLtvBps,
            liquidationThresholdBps,
            liquidationBonusBps,
            maxDepositCap: new BN(maxDepositCap.toString()),
        })
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            collateralMint,
            collateralConfig,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Update parameters on an existing `CollateralConfig` PDA.
     *
     * Caller must be the stablecoin authority. The collateral mint's
     * `CollateralConfig` PDA must already exist (use `registerCollateral` first).
     *
     * @param params  Updated risk parameters.
     * @returns       Transaction signature.
     */
    async updateCollateralConfig(params) {
        const { mint, collateralMint, whitelisted, maxLtvBps, liquidationThresholdBps, liquidationBonusBps, maxDepositCap, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [collateralConfig] = this.getCollateralConfigPda(mint, collateralMint);
        const { BN } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        return program.methods
            .updateCollateralConfig({
            whitelisted,
            maxLtvBps,
            liquidationThresholdBps,
            liquidationBonusBps,
            maxDepositCap: new BN(maxDepositCap.toString()),
        })
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            collateralMint,
            collateralConfig,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── Reads ───────────────────────────────────────────────────────────────
    /**
     * Fetch the `CollateralConfig` account for a given stablecoin + collateral mint pair.
     *
     * Returns `null` if the PDA has not been initialized.
     *
     * @param sssMint         The SSS-3 stablecoin mint.
     * @param collateralMint  The collateral token mint.
     * @returns               Decoded `CollateralConfigAccount` or `null`.
     */
    async getCollateralConfig(sssMint, collateralMint) {
        const program = await this._loadProgram();
        const [pda] = this.getCollateralConfigPda(sssMint, collateralMint);
        try {
            const raw = await program.account.collateralConfig.fetch(pda);
            return {
                sssMint: raw.sssMint,
                collateralMint: raw.collateralMint,
                whitelisted: raw.whitelisted,
                maxLtvBps: raw.maxLtvBps,
                liquidationThresholdBps: raw.liquidationThresholdBps,
                liquidationBonusBps: raw.liquidationBonusBps,
                maxDepositCap: BigInt(raw.maxDepositCap.toString()),
                totalDeposited: BigInt(raw.totalDeposited.toString()),
            };
        }
        catch {
            return null;
        }
    }
    /**
     * Check whether a collateral mint is currently whitelisted for an SSS-3 stablecoin.
     *
     * Returns `false` if the `CollateralConfig` PDA does not exist.
     *
     * @param sssMint         The SSS-3 stablecoin mint.
     * @param collateralMint  The collateral token mint to check.
     * @returns               `true` if whitelisted.
     */
    async isWhitelisted(sssMint, collateralMint) {
        const config = await this.getCollateralConfig(sssMint, collateralMint);
        return config?.whitelisted ?? false;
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
exports.CollateralConfigModule = CollateralConfigModule;
//# sourceMappingURL=CollateralConfigModule.js.map