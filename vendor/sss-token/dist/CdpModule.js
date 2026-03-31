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
exports.CdpModule = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
const client_1 = require("@pythnetwork/client");
const SolanaStablecoin_1 = require("./SolanaStablecoin");
// ─── Constants ─────────────────────────────────────────────────────────────
const COLLATERAL_VAULT_SEED = Buffer.from('cdp-collateral-vault');
const CDP_POSITION_SEED = Buffer.from('cdp-position');
const STABLECOIN_CONFIG_SEED = Buffer.from('stablecoin-config');
/** Minimum collateral ratio: 150% (15_000 bps) */
const MIN_COLLATERAL_RATIO_BPS = 15000;
/** Liquidation threshold: 120% (12_000 bps) */
const LIQUIDATION_THRESHOLD_BPS = 12000;
// ─── PDA helpers ─────────────────────────────────────────────────────────────
function getConfigPda(sssMint, programId) {
    const [pda] = web3_js_1.PublicKey.findProgramAddressSync([STABLECOIN_CONFIG_SEED, sssMint.toBuffer()], programId);
    return pda;
}
function getCollateralVaultPda(sssMint, user, collateralMint, programId) {
    const [pda] = web3_js_1.PublicKey.findProgramAddressSync([
        COLLATERAL_VAULT_SEED,
        sssMint.toBuffer(),
        user.toBuffer(),
        collateralMint.toBuffer(),
    ], programId);
    return pda;
}
function getCdpPositionPda(sssMint, user, programId) {
    const [pda] = web3_js_1.PublicKey.findProgramAddressSync([CDP_POSITION_SEED, sssMint.toBuffer(), user.toBuffer()], programId);
    return pda;
}
// ─── CdpModule ────────────────────────────────────────────────────────────────
/**
 * SDK module for the Direction 2 Multi-Collateral CDP system.
 *
 * Wraps the four on-chain CDP instructions:
 *  - `cdp_deposit_collateral`
 *  - `cdp_borrow_stable`
 *  - `cdp_repay_stable`
 *  - `cdp_liquidate` (via `getPosition` helper for off-chain monitoring)
 *
 * @example
 * ```ts
 * const cdp = new CdpModule(provider, sssMint);
 * await cdp.depositCollateral({ collateralMint, amount: 1_000_000n, ... });
 * await cdp.borrowStable({ collateralMint, amount: 500_000n, ... });
 * const pos = await cdp.getPosition(wallet.publicKey, connection);
 * ```
 */
class CdpModule {
    constructor(provider, sssMint, programId = SolanaStablecoin_1.SSS_TOKEN_PROGRAM_ID) {
        this._program = null;
        this.provider = provider;
        this.sssMint = sssMint;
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
    // ─── depositCollateral ───────────────────────────────────────────────────
    /**
     * Deposit SPL token collateral into the user's per-collateral vault.
     *
     * Creates the `CollateralVault` PDA on first deposit for this collateral type.
     * The `vaultTokenAccount` must already exist and be owned by the vault PDA.
     */
    async depositCollateral(params) {
        const program = await this._loadProgram();
        const user = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.sssMint, this.programId);
        const collateralVaultPda = getCollateralVaultPda(this.sssMint, user, params.collateralMint, this.programId);
        const tokenProgram = params.collateralTokenProgram ?? spl_token_1.TOKEN_PROGRAM_ID;
        return program.methods
            .cdpDepositCollateral(new anchor_1.BN(params.amount.toString()))
            .accounts({
            user,
            config: configPda,
            sssMint: this.sssMint,
            collateralMint: params.collateralMint,
            collateralVault: collateralVaultPda,
            vaultTokenAccount: params.vaultTokenAccount,
            userCollateralAccount: params.userCollateralAccount,
            tokenProgram,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── borrowStable ────────────────────────────────────────────────────────
    /**
     * Borrow SSS-3 stablecoins against deposited collateral.
     *
     * Enforces ≥150% collateral ratio using a Pyth price feed.
     * Creates the `CdpPosition` PDA on first borrow.
     */
    async borrowStable(params) {
        const program = await this._loadProgram();
        const user = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.sssMint, this.programId);
        const collateralVaultPda = getCollateralVaultPda(this.sssMint, user, params.collateralMint, this.programId);
        const cdpPositionPda = getCdpPositionPda(this.sssMint, user, this.programId);
        const tokenProgram = params.collateralTokenProgram ?? spl_token_1.TOKEN_2022_PROGRAM_ID;
        return program.methods
            .cdpBorrowStable(new anchor_1.BN(params.amount.toString()))
            .accounts({
            user,
            config: configPda,
            sssMint: this.sssMint,
            collateralMint: params.collateralMint,
            collateralVault: collateralVaultPda,
            cdpPosition: cdpPositionPda,
            userSssAccount: params.userSssAccount,
            pythPriceFeed: params.pythPriceFeed,
            tokenProgram,
            systemProgram: (await Promise.resolve().then(() => __importStar(require('@solana/web3.js')))).SystemProgram.programId,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── repayStable ─────────────────────────────────────────────────────────
    /**
     * Repay SSS-3 stablecoin debt, burning tokens and releasing collateral
     * proportionally from the vault.
     */
    async repayStable(params) {
        const program = await this._loadProgram();
        const user = this.provider.wallet.publicKey;
        const configPda = getConfigPda(this.sssMint, this.programId);
        const collateralVaultPda = getCollateralVaultPda(this.sssMint, user, params.collateralMint, this.programId);
        const cdpPositionPda = getCdpPositionPda(this.sssMint, user, this.programId);
        const tokenProgram = params.collateralTokenProgram ?? spl_token_1.TOKEN_PROGRAM_ID;
        return program.methods
            .cdpRepayStable(new anchor_1.BN(params.amount.toString()))
            .accounts({
            user,
            config: configPda,
            sssMint: this.sssMint,
            collateralMint: params.collateralMint,
            collateralVault: collateralVaultPda,
            cdpPosition: cdpPositionPda,
            userSssAccount: params.userSssAccount,
            vaultTokenAccount: params.vaultTokenAccount,
            userCollateralAccount: params.userCollateralAccount,
            sssTokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            collateralTokenProgram: tokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── getPosition ─────────────────────────────────────────────────────────
    /**
     * Fetch the full CDP position for a wallet across all collateral types.
     *
     * Reads on-chain `CdpPosition` and all associated `CollateralVault` PDAs.
     * Health metrics are computed client-side; prices are NOT fetched here —
     * pass `collateralUsdPrices` (mint→price) to get accurate ratio/health.
     *
     * @param wallet        - The wallet to query
     * @param connection    - Solana connection
     * @param collateralMints  - List of collateral mints to check vaults for
     * @param collateralUsdPrices - Optional map of mint → USD price per base unit
     */
    async getPosition(wallet, connection, collateralMints = [], collateralUsdPrices) {
        const program = await this._loadProgram();
        const cdpPositionPda = getCdpPositionPda(this.sssMint, wallet, this.programId);
        // Fetch CdpPosition on-chain; if it doesn't exist, return zeroed position
        let debtAmount = 0n;
        try {
            const positionAccount = await program.account.cdpPosition.fetch(cdpPositionPda);
            debtAmount = BigInt(positionAccount.debtAmount.toString());
        }
        catch {
            // Position doesn't exist yet — return empty
            return {
                owner: wallet,
                collateral: [],
                debtUsdc: 0,
                ratio: Infinity,
                healthFactor: Infinity,
                liquidationPrice: 0,
            };
        }
        // Fetch all collateral vaults
        const collateralEntries = [];
        for (const mint of collateralMints) {
            const vaultPda = getCollateralVaultPda(this.sssMint, wallet, mint, this.programId);
            try {
                const vaultAccount = await program.account.collateralVault.fetch(vaultPda);
                collateralEntries.push({
                    mint,
                    deposited: BigInt(vaultAccount.depositedAmount.toString()),
                    vaultPda,
                    vaultTokenAccount: vaultAccount.vaultTokenAccount,
                });
            }
            catch {
                // Vault doesn't exist for this mint — skip
            }
        }
        // Compute health metrics
        const debtUsdc = Number(debtAmount) / 1e6;
        if (debtAmount === 0n) {
            return {
                owner: wallet,
                collateral: collateralEntries,
                debtUsdc: 0,
                ratio: Infinity,
                healthFactor: Infinity,
                liquidationPrice: 0,
            };
        }
        // Total collateral value in USD (requires price map)
        let totalCollateralUsd = 0;
        if (collateralUsdPrices && collateralUsdPrices.size > 0) {
            for (const entry of collateralEntries) {
                const price = collateralUsdPrices.get(entry.mint.toBase58()) ?? 0;
                totalCollateralUsd += (Number(entry.deposited) / 1e6) * price;
            }
        }
        const ratio = totalCollateralUsd > 0 ? totalCollateralUsd / debtUsdc : 0;
        const liquidationRatio = LIQUIDATION_THRESHOLD_BPS / 10000; // 1.2
        const healthFactor = totalCollateralUsd > 0 ? totalCollateralUsd / (debtUsdc * liquidationRatio) : 0;
        // Liquidation price for first collateral entry
        let liquidationPrice = 0;
        if (collateralEntries.length > 0 && debtAmount > 0n) {
            const firstEntry = collateralEntries[0];
            const depositedUnits = Number(firstEntry.deposited) / 1e6;
            if (depositedUnits > 0) {
                // Price at which value = debt * liquidation_threshold
                liquidationPrice = (debtUsdc * liquidationRatio) / depositedUnits;
            }
        }
        return {
            owner: wallet,
            collateral: collateralEntries,
            debtUsdc,
            ratio,
            healthFactor,
            liquidationPrice,
        };
    }
    // ─── fetchCdpPosition ────────────────────────────────────────────────────
    /**
     * Fetch a wallet's CDP position, reading live Pyth oracle prices for each
     * collateral type to compute accurate health metrics.
     *
     * Automatically discovers all collateral vaults for the wallet by scanning
     * on-chain `CollateralVault` PDAs. Pyth prices are fetched for each vault's
     * collateral mint when `pythFeeds` is supplied.
     *
     * @param wallet       - The wallet to query
     * @param connection   - Solana connection
     * @param pythFeeds    - Optional map of collateral mint → Pyth price feed PublicKey
     */
    async fetchCdpPosition(wallet, connection, pythFeeds) {
        const program = await this._loadProgram();
        const cdpPositionPda = getCdpPositionPda(this.sssMint, wallet, this.programId);
        // 1. Try to fetch on-chain CdpPosition
        let debtAmount = 0n;
        let lockedCollateralMint = null;
        try {
            const positionAccount = await program.account.cdpPosition.fetch(cdpPositionPda);
            debtAmount = BigInt(positionAccount.debtAmount.toString());
            if (positionAccount.collateralMint && !positionAccount.collateralMint.equals(web3_js_1.PublicKey.default)) {
                lockedCollateralMint = positionAccount.collateralMint;
            }
        }
        catch {
            return {
                owner: wallet,
                collateral: [],
                debtUsdc: 0,
                ratio: Infinity,
                healthFactor: Infinity,
                liquidationPrice: 0,
            };
        }
        // 2. Discover collateral vaults for this wallet via getProgramAccounts
        const COLLATERAL_VAULT_DISCRIMINATOR = Buffer.from([
            0xdd, 0xf0, 0xee, 0x06, 0xf8, 0x78, 0x4c, 0x5e,
        ]);
        const vaultAccounts = await connection.getProgramAccounts(this.programId, {
            filters: [
                { memcmp: { offset: 0, bytes: COLLATERAL_VAULT_DISCRIMINATOR.toString('base64') } },
                { memcmp: { offset: 8, bytes: wallet.toBase58() } }, // owner field
            ],
        });
        const collateralEntries = [];
        const collateralUsdPrices = new Map();
        // 3. Fetch Pyth prices for known feeds
        if (pythFeeds && pythFeeds.size > 0) {
            const feedKeys = Array.from(pythFeeds.values());
            const feedAccounts = await connection.getMultipleAccountsInfo(feedKeys);
            let i = 0;
            for (const [mintKey, feedPubkey] of pythFeeds.entries()) {
                const accountInfo = feedAccounts[i++];
                if (!accountInfo)
                    continue;
                try {
                    const priceData = (0, client_1.parsePriceData)(accountInfo.data);
                    if (priceData.price !== undefined && priceData.price > 0) {
                        collateralUsdPrices.set(mintKey, priceData.price);
                    }
                }
                catch {
                    // Price feed parse failed — skip
                }
            }
        }
        // 4. Parse vault accounts
        for (const { account } of vaultAccounts) {
            try {
                const vaultData = await program.account.collateralVault.coder.accounts.decode('CollateralVault', account.data);
                const vaultPda = getCollateralVaultPda(this.sssMint, wallet, vaultData.collateralMint, this.programId);
                collateralEntries.push({
                    mint: vaultData.collateralMint,
                    deposited: BigInt(vaultData.depositedAmount.toString()),
                    vaultPda,
                    vaultTokenAccount: vaultData.vaultTokenAccount,
                });
            }
            catch {
                // Decode failed — skip
            }
        }
        // Fallback: if single-collateral position and no vaults found via scan, derive directly
        if (collateralEntries.length === 0 && lockedCollateralMint) {
            const vaultPda = getCollateralVaultPda(this.sssMint, wallet, lockedCollateralMint, this.programId);
            try {
                const vaultAccount = await program.account.collateralVault.fetch(vaultPda);
                collateralEntries.push({
                    mint: lockedCollateralMint,
                    deposited: BigInt(vaultAccount.depositedAmount.toString()),
                    vaultPda,
                    vaultTokenAccount: vaultAccount.vaultTokenAccount,
                });
            }
            catch { /* vault not found */ }
        }
        // 5. Compute health metrics
        const debtUsdc = Number(debtAmount) / 1e6;
        if (debtAmount === 0n) {
            return {
                owner: wallet,
                collateral: collateralEntries,
                debtUsdc: 0,
                ratio: Infinity,
                healthFactor: Infinity,
                liquidationPrice: 0,
            };
        }
        let totalCollateralUsd = 0;
        for (const entry of collateralEntries) {
            const price = collateralUsdPrices.get(entry.mint.toBase58()) ?? 0;
            totalCollateralUsd += (Number(entry.deposited) / 1e6) * price;
        }
        const ratio = totalCollateralUsd > 0 ? totalCollateralUsd / debtUsdc : 0;
        const liquidationRatio = LIQUIDATION_THRESHOLD_BPS / 10000; // 1.2
        const healthFactor = totalCollateralUsd > 0 ? totalCollateralUsd / (debtUsdc * liquidationRatio) : 0;
        let liquidationPrice = 0;
        if (collateralEntries.length > 0 && debtAmount > 0n) {
            const firstEntry = collateralEntries[0];
            const depositedUnits = Number(firstEntry.deposited) / 1e6;
            if (depositedUnits > 0) {
                liquidationPrice = (debtUsdc * liquidationRatio) / depositedUnits;
            }
        }
        return {
            owner: wallet,
            collateral: collateralEntries,
            debtUsdc,
            ratio,
            healthFactor,
            liquidationPrice,
        };
    }
    // ─── fetchCollateralTypes ─────────────────────────────────────────────────
    /**
     * Enumerate all distinct collateral types currently in use across all CDP
     * positions for this SSS mint, by scanning on-chain `CollateralVault` PDAs.
     *
     * Optionally fetches live Pyth prices for each collateral type.
     *
     * @param connection    - Solana connection
     * @param pythFeeds     - Optional map of collateral mint → Pyth price feed PublicKey
     */
    async fetchCollateralTypes(connection, pythFeeds) {
        const program = await this._loadProgram();
        // Fetch all CollateralVault PDAs for this program
        // Discriminator filter: first 8 bytes of sha256("account:CollateralVault")
        const COLLATERAL_VAULT_DISCRIMINATOR = Buffer.from([
            0xdd, 0xf0, 0xee, 0x06, 0xf8, 0x78, 0x4c, 0x5e,
        ]);
        const vaultAccounts = await connection.getProgramAccounts(this.programId, {
            filters: [
                {
                    memcmp: {
                        offset: 0,
                        bytes: COLLATERAL_VAULT_DISCRIMINATOR.toString('base64'),
                    },
                },
            ],
        });
        // Aggregate by collateral mint
        const mintStats = new Map();
        for (const { account } of vaultAccounts) {
            try {
                const vaultData = program.coder.accounts.decode('CollateralVault', account.data);
                const mint = vaultData.collateralMint;
                const mintKey = mint.toBase58();
                const existing = mintStats.get(mintKey);
                const deposited = BigInt(vaultData.depositedAmount.toString());
                if (existing) {
                    existing.activeVaults += 1;
                    existing.totalDeposited += deposited;
                }
                else {
                    mintStats.set(mintKey, { mint, activeVaults: 1, totalDeposited: deposited });
                }
            }
            catch {
                // Skip malformed accounts
            }
        }
        // Fetch Pyth prices if feeds are provided
        const priceMap = new Map();
        if (pythFeeds && pythFeeds.size > 0) {
            const mintKeys = Array.from(pythFeeds.keys());
            const feedPubkeys = mintKeys.map((k) => pythFeeds.get(k));
            const feedAccounts = await connection.getMultipleAccountsInfo(feedPubkeys);
            for (let i = 0; i < mintKeys.length; i++) {
                const accountInfo = feedAccounts[i];
                if (!accountInfo)
                    continue;
                try {
                    const priceData = (0, client_1.parsePriceData)(accountInfo.data);
                    if (priceData.price !== undefined && priceData.price > 0) {
                        priceMap.set(mintKeys[i], priceData.price);
                    }
                }
                catch {
                    // Malformed price feed — skip
                }
            }
        }
        // Build result
        const result = [];
        for (const [mintKey, stats] of mintStats.entries()) {
            const pythPriceFeed = pythFeeds?.get(mintKey);
            result.push({
                mint: stats.mint,
                activeVaults: stats.activeVaults,
                totalDeposited: stats.totalDeposited,
                usdPrice: priceMap.get(mintKey),
                pythPriceFeed,
            });
        }
        return result;
    }
    // ─── PDA utilities ───────────────────────────────────────────────────────
    /** Derive the CollateralVault PDA for a (user, collateral mint) pair. */
    getCollateralVaultPda(user, collateralMint) {
        return getCollateralVaultPda(this.sssMint, user, collateralMint, this.programId);
    }
    /** Derive the CdpPosition PDA for a user. */
    getCdpPositionPda(user) {
        return getCdpPositionPda(this.sssMint, user, this.programId);
    }
}
exports.CdpModule = CdpModule;
//# sourceMappingURL=CdpModule.js.map