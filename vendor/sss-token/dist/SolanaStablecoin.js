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
exports.SolanaStablecoin = exports.SSS_TRANSFER_HOOK_PROGRAM_ID = exports.SSS_TOKEN_PROGRAM_ID = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
/** Deployed program IDs (devnet + localnet) — matches Anchor.toml (SSS-DEVNET-002) */
exports.SSS_TOKEN_PROGRAM_ID = new web3_js_1.PublicKey('2haUR6bUPcWXkCG9bZCPvVJYvtkGRDHnLtX1X1j9zbUY');
exports.SSS_TRANSFER_HOOK_PROGRAM_ID = new web3_js_1.PublicKey('phAtzRyRUJGpMC3ftAtWzoaX7UkghRe9x5KTig8jPQp');
const CONFIG_SEED = Buffer.from('stablecoin-config');
const MINTER_SEED = Buffer.from('minter-info');
/**
 * Main SDK class for the Solana Stablecoin Standard.
 *
 * @example SSS-1 (minimal)
 * ```ts
 * const stablecoin = await SolanaStablecoin.create(provider, {
 *   preset: 'SSS-1',
 *   name: 'My Stable',
 *   symbol: 'MST',
 *   decimals: 6,
 * });
 * ```
 *
 * @example SSS-2 (compliant)
 * ```ts
 * const stablecoin = await SolanaStablecoin.create(provider, {
 *   preset: 'SSS-2',
 *   name: 'USD Stable',
 *   symbol: 'USDS',
 *   decimals: 6,
 *   transferHookProgram: hookProgramId,
 * });
 * ```
 */
class SolanaStablecoin {
    constructor(provider, mint, configPda, config, programId) {
        /**
         * Load the Anchor program instance (lazy, cached per instance).
         * @internal
         */
        this._program = null;
        this.provider = provider;
        this.mint = mint;
        this.configPda = configPda;
        this.config = config;
        this.programId = programId;
    }
    /**
     * Derive the config PDA for a given mint.
     */
    static getConfigPda(mint, programId = exports.SSS_TOKEN_PROGRAM_ID) {
        return web3_js_1.PublicKey.findProgramAddressSync([CONFIG_SEED, mint.toBuffer()], programId);
    }
    /**
     * Derive the minter PDA.
     */
    static getMinterPda(configPda, minter, programId = exports.SSS_TOKEN_PROGRAM_ID) {
        return web3_js_1.PublicKey.findProgramAddressSync([MINTER_SEED, configPda.toBuffer(), minter.toBuffer()], programId);
    }
    /**
     * Create and initialize a new stablecoin mint via the on-chain program.
     *
     * Calls the `initialize` instruction which:
     *  - Creates the Token-2022 mint account
     *  - Initialises the StablecoinConfig PDA
     *  - Stores preset, authorities, decimals, and optional transfer hook
     *
     * This is the primary entry point — it handles both SSS-1 and SSS-2.
     */
    static async create(provider, config, options = {}) {
        const programId = options.programId ?? exports.SSS_TOKEN_PROGRAM_ID;
        const payer = provider.wallet.publicKey;
        const decimals = config.decimals ?? 6;
        // Generate a fresh mint keypair — passed as a signer to initialize
        const mintKeypair = web3_js_1.Keypair.generate();
        const mint = mintKeypair.publicKey;
        // Derive config PDA
        const [configPda] = SolanaStablecoin.getConfigPda(mint, programId);
        // Load the Anchor program — pass programId explicitly so the on-chain
        // program address matches PDA derivation when using non-default IDs
        // (e.g. custom devnet deploy vs the declare_id! default in the IDL).
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        const program = new AnchorProgram({ ...idl, address: programId.toBase58() }, provider);
        // Build InitializeParams matching the IDL struct
        // Detect which fields the deployed IDL supports
        const idlAny = idl;
        const initParamType = idlAny.types?.find((t) => t.name === 'InitializeParams');
        const idlFieldNames = new Set(initParamType?.type?.fields?.map((f) => f.name) ?? []);
        const hasField = (snake) => idlFieldNames.has(snake);
        const presetNum = config.preset === 'SSS-1' ? 1 : config.preset === 'SSS-2' ? 2 : 3;
        const initParams = {
            preset: presetNum,
            decimals,
            name: config.name,
            symbol: config.symbol,
            uri: config.uri ?? '',
            // Anchor JS serializes struct fields using camelCase names matching the
            // generated TypeScript types — use transferHookProgram, not transfer_hook_program.
            transferHookProgram: config.preset === 'SSS-2' && config.transferHookProgram
                ? config.transferHookProgram
                : null,
            // SSS-3 fields
            collateralMint: config.collateralMint ?? null,
            reserveVault: config.reserveVault ?? null,
            maxSupply: config.maxSupply !== undefined && config.maxSupply > 0n
                ? new anchor_1.BN(config.maxSupply.toString())
                : null,
        };
        // SSS-106: only include if deployed IDL supports these fields
        if (hasField('feature_flags')) {
            initParams['featureFlags'] = config.featureFlags !== undefined ? new anchor_1.BN(config.featureFlags.toString()) : null;
        }
        if (hasField('auditor_elgamal_pubkey')) {
            initParams['auditorElgamalPubkey'] = config.auditorElGamalPubkey ? Array.from(config.auditorElGamalPubkey) : null;
        }
        // SSS-085: timelock delay — only if deployed IDL supports it
        if (hasField('admin_timelock_delay')) {
            initParams['adminTimelockDelay'] = config.adminTimelockDelay !== undefined ? new anchor_1.BN(config.adminTimelockDelay) : new anchor_1.BN(0);
        }
        // SSS-147a: squads multisig — only if deployed IDL supports it
        if (hasField('squads_multisig')) {
            initParams['squadsMultisig'] = null;
        }
        // Build accounts — ctConfig is optional and only included when the CT flag is set
        const FLAG_CT = 1n << 5n; // 0x20 — FLAG_CONFIDENTIAL_TRANSFERS
        const CT_CONFIG_SEED_LOCAL = Buffer.from('ct-config');
        const accounts = {
            payer,
            mint,
            config: configPda,
            tokenProgram: new web3_js_1.PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'),
            systemProgram: new web3_js_1.PublicKey('11111111111111111111111111111111'),
            rent: new web3_js_1.PublicKey('SysvarRent111111111111111111111111111111111'),
        };
        if (config.featureFlags !== undefined && (config.featureFlags & FLAG_CT) !== 0n) {
            const [ctConfigPda] = web3_js_1.PublicKey.findProgramAddressSync([CT_CONFIG_SEED_LOCAL, mint.toBuffer()], programId);
            accounts['ctConfig'] = ctConfigPda;
        }
        await program.methods
            .initialize(initParams)
            .accounts(accounts)
            .signers([mintKeypair])
            .rpc({ commitment: 'confirmed' });
        const instance = new SolanaStablecoin(provider, mint, configPda, config, programId);
        instance._program = program;
        return instance;
    }
    /**
     * Load an existing stablecoin by mint address.
     */
    static async load(provider, mint, config, options = {}) {
        const programId = options.programId ?? exports.SSS_TOKEN_PROGRAM_ID;
        const [configPda] = SolanaStablecoin.getConfigPda(mint, programId);
        return new SolanaStablecoin(provider, mint, configPda, config, programId);
    }
    /**
     * Mint tokens to a recipient via the on-chain `mint` instruction.
     *
     * The caller (provider.wallet) must be a registered minter with sufficient
     * remaining cap. The recipient ATA is created if it does not yet exist.
     */
    async mintTo(params) {
        const connection = this.provider.connection;
        const minter = this.provider.wallet.publicKey;
        // provider.wallet is an Anchor Wallet; spl-token needs the raw Keypair (.payer)
        const feePayer = this.provider.wallet.payer ?? this.provider.wallet;
        // Ensure recipient has a Token-2022 ATA
        const recipientAta = await (0, spl_token_1.getOrCreateAssociatedTokenAccount)(connection, feePayer, params.mint, params.recipient, false, 'confirmed', { commitment: 'confirmed' }, spl_token_1.TOKEN_2022_PROGRAM_ID);
        const [configPda] = SolanaStablecoin.getConfigPda(params.mint, this.programId);
        const [minterPda] = SolanaStablecoin.getMinterPda(configPda, minter, this.programId);
        const program = await this._loadProgram();
        return program.methods
            .mint(new anchor_1.BN(params.amount.toString()))
            .accounts({
            minter,
            config: configPda,
            mint: params.mint,
            minterInfo: minterPda,
            recipientTokenAccount: recipientAta.address,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Burn tokens from a source account via the on-chain `burn` instruction.
     *
     * The caller (provider.wallet) must be a registered minter.
     */
    async burnFrom(params) {
        const minter = this.provider.wallet.publicKey;
        const [configPda] = SolanaStablecoin.getConfigPda(params.mint, this.programId);
        const [minterPda] = SolanaStablecoin.getMinterPda(configPda, minter, this.programId);
        const program = await this._loadProgram();
        return program.methods
            .burn(new anchor_1.BN(params.amount.toString()))
            .accounts({
            minter,
            config: configPda,
            mint: params.mint,
            minterInfo: minterPda,
            sourceTokenAccount: params.source,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Freeze a token account (compliance action).
     * Calls the on-chain `freeze_account` instruction — the program does CPI
     * with the config PDA as the freeze authority signer.
     * Caller (provider.wallet) must be the compliance authority.
     */
    async freeze(params) {
        const [configPda] = SolanaStablecoin.getConfigPda(params.mint, this.programId);
        const program = await this._loadProgram();
        return program.methods
            .freezeAccount()
            .accounts({
            complianceAuthority: this.provider.wallet.publicKey,
            config: configPda,
            mint: params.mint,
            targetTokenAccount: params.targetTokenAccount,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Thaw a frozen token account.
     * Calls the on-chain `thaw_account` instruction — the program does CPI
     * with the config PDA as the freeze authority signer.
     * Caller (provider.wallet) must be the compliance authority.
     */
    async thaw(params) {
        const [configPda] = SolanaStablecoin.getConfigPda(params.mint, this.programId);
        const program = await this._loadProgram();
        return program.methods
            .thawAccount()
            .accounts({
            complianceAuthority: this.provider.wallet.publicKey,
            config: configPda,
            mint: params.mint,
            targetTokenAccount: params.targetTokenAccount,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Pause the stablecoin — rejects all mint operations while paused.
     * Caller must be the admin authority.
     */
    async pause() {
        const program = await this._loadProgram();
        return program.methods
            .pause()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Unpause the stablecoin — re-enables minting.
     * Caller must be the admin authority.
     */
    async unpause() {
        const program = await this._loadProgram();
        return program.methods
            .unpause()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Register or update a minter with a cap.
     * Caller must be the admin authority.
     *
     * @param params.minter  - The public key to authorize as a minter.
     * @param params.cap     - Maximum tokens (in base units) this minter may
     *                         mint in total. Pass `0n` for unlimited.
     */
    async updateMinter(params) {
        const program = await this._loadProgram();
        const [minterPda] = SolanaStablecoin.getMinterPda(this.configPda, params.minter, this.programId);
        return program.methods
            .updateMinter(new anchor_1.BN(params.cap.toString()))
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            minter: params.minter,
            minterInfo: minterPda,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            systemProgram: web3_js_1.SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Revoke a minter — closes the minter PDA and removes their authorization.
     * Caller must be the admin authority.
     */
    async revokeMinter(params) {
        const program = await this._loadProgram();
        const [minterPda] = SolanaStablecoin.getMinterPda(this.configPda, params.minter, this.programId);
        return program.methods
            .revokeMinter()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            minter: params.minter,
            minterInfo: minterPda,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Transfer the admin or compliance authority to a new keypair.
     * Caller must be the current admin authority.
     *
     * Pass only the fields you want to update — omitted fields are left unchanged.
     *
     * @deprecated For two-step authority transfer, use `proposeAuthority` +
     * `acceptAuthority` / `acceptComplianceAuthority` instead.
     */
    async updateRoles(params) {
        const program = await this._loadProgram();
        return program.methods
            .updateRoles(params.newAuthority ?? null, params.newComplianceAuthority ?? null)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Propose a new admin or compliance authority (step 1 of two-step transfer).
     *
     * Sets `pending_authority` or `pending_compliance_authority` in the config PDA.
     * The proposed party must call `acceptAuthority` / `acceptComplianceAuthority`
     * to complete the transfer.
     *
     * @param params.proposed - The proposed new authority public key.
     * @param isCompliance    - `true` to propose a new compliance authority;
     *                          `false` (default) to propose a new admin authority.
     */
    async proposeAuthority(params, isCompliance = false) {
        const program = await this._loadProgram();
        // update_roles with ONE field set initiates a two-step proposal:
        // the on-chain program stores it in pending_authority /
        // pending_compliance_authority and emits AuthorityProposed.
        return program.methods
            .updateRoles(isCompliance ? null : params.proposed, isCompliance ? params.proposed : null)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Accept a pending admin authority transfer (step 2 of two-step transfer).
     *
     * Must be called by the wallet that was set as `pending_authority`.
     * Completes the transfer and emits `AuthorityAccepted`.
     */
    async acceptAuthority() {
        const program = await this._loadProgram();
        return program.methods
            .acceptAuthority()
            .accounts({
            pending: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Accept a pending compliance authority transfer (step 2 of two-step transfer).
     *
     * Must be called by the wallet that was set as `pending_compliance_authority`.
     * Completes the transfer and emits `AuthorityAccepted` with `is_compliance = true`.
     */
    async acceptComplianceAuthority() {
        const program = await this._loadProgram();
        return program.methods
            .acceptComplianceAuthority()
            .accounts({
            pending: this.provider.wallet.publicKey,
            config: this.configPda,
            mint: this.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Deposit collateral into the reserve vault (SSS-3 only).
     *
     * Caller (provider.wallet) must be a registered minter.
     * Emits `CollateralDeposited`.
     */
    async depositCollateral(params) {
        const program = await this._loadProgram();
        return program.methods
            .depositCollateral(new anchor_1.BN(params.amount.toString()))
            .accounts({
            depositor: this.provider.wallet.publicKey,
            config: this.configPda,
            sssMint: this.mint,
            collateralMint: params.collateralMint,
            depositorCollateral: params.depositorCollateral,
            reserveVault: params.reserveVault,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Redeem SSS tokens for collateral from the reserve vault (SSS-3 only).
     *
     * Burns `amount` SSS tokens and transfers proportional collateral back to
     * the redeemer.  Emits `CollateralRedeemed`.
     */
    async redeem(params) {
        const { TOKEN_PROGRAM_ID } = await Promise.resolve().then(() => __importStar(require('@solana/spl-token')));
        const program = await this._loadProgram();
        return program.methods
            .redeem(new anchor_1.BN(params.amount.toString()))
            .accounts({
            redeemer: this.provider.wallet.publicKey,
            config: this.configPda,
            sssMint: this.mint,
            redeemerSssAccount: params.redeemerSssAccount,
            collateralMint: params.collateralMint,
            reserveVault: params.reserveVault,
            redeemerCollateral: params.redeemerCollateral,
            sssTokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            collateralTokenProgram: params.collateralTokenProgram ?? TOKEN_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    async _loadProgram() {
        if (this._program)
            return this._program;
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_token.json')));
        // Override address in IDL so program calls go to the correct deployment
        // (e.g. a custom devnet deploy) rather than the declare_id! default.
        this._program = new AnchorProgram({ ...idl, address: this.programId.toBase58() }, this.provider);
        return this._program;
    }
    /**
     * Get the total supply info for this mint by reading the on-chain
     * StablecoinConfig PDA.  Falls back to the raw Token-2022 mint supply if
     * the config account does not yet exist (e.g. unit-test environments where
     * the program has not been initialised).
     */
    async getTotalSupply() {
        try {
            const program = await this._loadProgram();
            const configAccount = await program.account.stablecoinConfig.fetch(this.configPda);
            const totalMinted = BigInt(configAccount.totalMinted.toString());
            const totalBurned = BigInt(configAccount.totalBurned.toString());
            return {
                totalMinted,
                totalBurned,
                circulatingSupply: totalMinted - totalBurned,
            };
        }
        catch {
            // Fallback: read from the Token-2022 mint account directly
            const conn = this.provider.connection;
            const mintInfo = await conn.getParsedAccountInfo(this.mint);
            if (!mintInfo.value)
                throw new Error(`Mint ${this.mint} not found`);
            const data = mintInfo.value.data.parsed?.info;
            const supply = BigInt(data?.supply ?? 0);
            return {
                totalMinted: supply,
                totalBurned: 0n,
                circulatingSupply: supply,
            };
        }
    }
}
exports.SolanaStablecoin = SolanaStablecoin;
//# sourceMappingURL=SolanaStablecoin.js.map