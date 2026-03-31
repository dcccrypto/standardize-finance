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
exports.InsuranceVaultModule = exports.FLAG_INSURANCE_VAULT_REQUIRED = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the Insurance Vault feature (SSS-151).
 *
 * When set in `StablecoinConfig.feature_flags`, an insurance vault is
 * required before minting is permitted.
 *
 * Matches `FLAG_INSURANCE_VAULT_REQUIRED` in the Anchor program.
 */
exports.FLAG_INSURANCE_VAULT_REQUIRED = 1n << 14n; // 0x4000
// ─── InsuranceVaultModule ─────────────────────────────────────────────────────
/**
 * InsuranceVaultModule — SDK client for the SSS Insurance Vault feature
 * (SSS-151).
 *
 * Wraps `init_insurance_vault`, `seed_insurance_vault`,
 * `replenish_insurance_vault`, and `draw_insurance` Anchor instructions.
 *
 * ## Workflow
 * 1. Admin calls `initInsuranceVault` to create the vault PDA and set
 *    `FLAG_INSURANCE_VAULT_REQUIRED`.
 * 2. Anyone (typically the issuer) calls `seedInsuranceVault` to deposit
 *    collateral until the `min_seed_bps` threshold is reached, unlocking
 *    minting.
 * 3. After a governance-approved draw event, anyone may call
 *    `replenishInsuranceVault` to top the vault back up.
 * 4. Governance (authority ± DAO proposal) calls `drawInsurance` to
 *    transfer funds out of the vault to a recovery account.
 *
 * @example
 * ```ts
 * import { InsuranceVaultModule } from '@sss/sdk';
 *
 * const iv = new InsuranceVaultModule(provider, programId);
 *
 * // 1. Initialise
 * await iv.initInsuranceVault({
 *   mint,
 *   vaultTokenAccount,
 *   minSeedBps: 500,          // 5%
 *   maxDrawPerEventBps: 1000, // 10%
 * });
 *
 * // 2. Seed
 * await iv.seedInsuranceVault({
 *   mint, depositorTokenAccount, vaultTokenAccount, collateralMint,
 *   amount: new BN(1_000_000),
 * });
 *
 * // 3. Draw (governance-controlled)
 * await iv.drawInsurance({
 *   mint, vaultTokenAccount, destinationTokenAccount, collateralMint,
 *   amount: new BN(50_000),
 *   reasonHash: Array.from(sha256("Protocol loss — event #42")),
 * });
 *
 * // 4. Replenish
 * await iv.replenishInsuranceVault({
 *   mint, contributorTokenAccount, vaultTokenAccount, collateralMint,
 *   amount: new BN(50_000),
 * });
 * ```
 */
class InsuranceVaultModule {
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider, programId) {
        /** Lazy-load + cache the Anchor program instance. @internal */
        this._program = null;
        this.provider = provider;
        this.programId = programId;
    }
    // ─── PDA helpers ──────────────────────────────────────────────────────────
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     *
     * Seeds: `[b"stablecoin-config", sss_mint]`
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([InsuranceVaultModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `InsuranceVault` PDA for the given mint.
     *
     * Seeds: `[b"insurance-vault", sss_mint]`
     *
     * The same PDA is used both for the on-chain `InsuranceVault` account
     * and as the vault_authority that signs transfers out of the token account.
     */
    getInsuranceVaultPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([InsuranceVaultModule.INSURANCE_VAULT_SEED, mint.toBuffer()], this.programId);
    }
    // ─── Writes ───────────────────────────────────────────────────────────────
    /**
     * Initialise the InsuranceVault PDA for this mint and enable
     * `FLAG_INSURANCE_VAULT_REQUIRED`.
     *
     * Calls `init_insurance_vault` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.
     *
     * @param params  `{ mint, vaultTokenAccount, minSeedBps, maxDrawPerEventBps }`
     * @returns       Transaction signature.
     */
    async initInsuranceVault(params) {
        const { mint, vaultTokenAccount, minSeedBps, maxDrawPerEventBps } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [insuranceVault] = this.getInsuranceVaultPda(mint);
        return program.methods
            .initInsuranceVault(minSeedBps, maxDrawPerEventBps)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            vaultTokenAccount,
            insuranceVault,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Deposit collateral into the insurance vault.
     *
     * Permissionless — anyone may call this to help the issuer reach the
     * `min_seed_bps` threshold (required before minting is allowed).
     *
     * Calls `seed_insurance_vault` on the SSS token program.
     *
     * @param params  `{ mint, depositorTokenAccount, vaultTokenAccount, collateralMint, amount }`
     * @returns       Transaction signature.
     */
    async seedInsuranceVault(params) {
        const { mint, depositorTokenAccount, vaultTokenAccount, collateralMint, amount, collateralTokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [insuranceVault] = this.getInsuranceVaultPda(mint);
        return program.methods
            .seedInsuranceVault(this._toBN(amount))
            .accounts({
            depositor: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            insuranceVault,
            depositorTokenAccount,
            vaultTokenAccount,
            collateralMint,
            collateralTokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Replenish the insurance vault after a draw event.
     *
     * Permissionless — anyone may call this to restore the vault balance.
     *
     * Calls `replenish_insurance_vault` on the SSS token program.
     *
     * @param params  `{ mint, contributorTokenAccount, vaultTokenAccount, collateralMint, amount }`
     * @returns       Transaction signature.
     */
    async replenishInsuranceVault(params) {
        const { mint, contributorTokenAccount, vaultTokenAccount, collateralMint, amount, collateralTokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [insuranceVault] = this.getInsuranceVaultPda(mint);
        return program.methods
            .replenishInsuranceVault(this._toBN(amount))
            .accounts({
            contributor: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            insuranceVault,
            contributorTokenAccount,
            vaultTokenAccount,
            collateralMint,
            collateralTokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Draw from the insurance vault to cover protocol losses.
     *
     * Governance-controlled: requires authority (+ DAO quorum when
     * `FLAG_DAO_COMMITTEE` is active).  The `daoProposal` account is
     * **required** when the DAO Committee flag is set.
     *
     * Calls `draw_insurance` on the SSS token program.
     *
     * @param params  `{ mint, vaultTokenAccount, destinationTokenAccount, collateralMint, amount, reasonHash, daoProposal? }`
     * @returns       Transaction signature.
     */
    async drawInsurance(params) {
        const { mint, vaultTokenAccount, destinationTokenAccount, collateralMint, amount, reasonHash, daoProposal, collateralTokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [insuranceVault] = this.getInsuranceVaultPda(mint);
        // vault_authority uses the same seeds as insurance_vault
        const [vaultAuthority] = this.getInsuranceVaultPda(mint);
        const reasonHashArray = Array.from(reasonHash);
        if (reasonHashArray.length !== 32) {
            throw new Error(`reasonHash must be exactly 32 bytes, got ${reasonHashArray.length}`);
        }
        const remainingAccounts = daoProposal
            ? [{ pubkey: daoProposal, isSigner: false, isWritable: true }]
            : [];
        return program.methods
            .drawInsurance(this._toBN(amount), reasonHashArray)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            sssMint: mint,
            insuranceVault,
            vaultTokenAccount,
            destinationTokenAccount,
            collateralMint,
            vaultAuthority,
            collateralTokenProgram,
        })
            .remainingAccounts(remainingAccounts)
            .rpc({ commitment: 'confirmed' });
    }
    // ─── Internals ────────────────────────────────────────────────────────────
    /** Convert a bigint / number / BN to a Anchor BN. @internal */
    _toBN(value) {
        if (value instanceof anchor_1.BN)
            return value;
        return new anchor_1.BN(value.toString());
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
exports.InsuranceVaultModule = InsuranceVaultModule;
InsuranceVaultModule.CONFIG_SEED = Buffer.from('stablecoin-config');
InsuranceVaultModule.INSURANCE_VAULT_SEED = Buffer.from('insurance-vault');
//# sourceMappingURL=InsuranceVaultModule.js.map