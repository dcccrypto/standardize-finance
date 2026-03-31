"use strict";
/**
 * SSS-101: MultiCollateralLiquidationModule
 *
 * TypeScript SDK for the multi-collateral liquidation engine (SSS-100).
 *
 * When SSS-100 anchor is merged, the on-chain `cdp_liquidate` instruction gains:
 *   - `collateral_mint` param — liquidator specifies which collateral to seize
 *   - `partial_amount` param — liquidator may repay only enough debt to restore health
 *   - `CollateralLiquidated` event emitted with collateral_mint field
 *
 * Until SSS-100 IDL is live this module exposes:
 *   - PDA helpers and type definitions
 *   - `calcLiquidationAmount`  — pure math helper (no RPC)
 *   - `fetchLiquidatableCDPs`  — scans on-chain positions and returns liquidatable ones
 *   - `liquidate`              — wraps the new cdp_liquidate instruction
 *
 * @module MultiCollateralLiquidationModule
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MultiCollateralLiquidationModule = exports.BPS_DENOMINATOR = exports.DEFAULT_LIQUIDATION_BONUS_BPS = exports.LIQUIDATION_THRESHOLD_BPS = exports.STABLECOIN_CONFIG_SEED = exports.COLLATERAL_CONFIG_SEED = exports.COLLATERAL_VAULT_SEED = exports.CDP_POSITION_SEED = void 0;
exports.deriveCdpPositionPda = deriveCdpPositionPda;
exports.deriveCollateralVaultPda = deriveCollateralVaultPda;
exports.deriveCollateralConfigPda = deriveCollateralConfigPda;
exports.deriveStablecoinConfigPda = deriveStablecoinConfigPda;
exports.calcLiquidationAmount = calcLiquidationAmount;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
// ─── Seeds (mirrors on-chain program) ────────────────────────────────────────
exports.CDP_POSITION_SEED = Buffer.from('cdp-position');
exports.COLLATERAL_VAULT_SEED = Buffer.from('cdp-collateral-vault');
exports.COLLATERAL_CONFIG_SEED = Buffer.from('collateral-config');
exports.STABLECOIN_CONFIG_SEED = Buffer.from('stablecoin-config');
// ─── Constants ────────────────────────────────────────────────────────────────
/** Liquidation threshold: 12 000 bps = 120% */
exports.LIQUIDATION_THRESHOLD_BPS = 12000;
/** Default liquidation bonus if no CollateralConfig is set: 500 bps = 5% */
exports.DEFAULT_LIQUIDATION_BONUS_BPS = 500;
/** BPS denominator */
exports.BPS_DENOMINATOR = 10000;
// ─── PDA Helpers ─────────────────────────────────────────────────────────────
/**
 * Derive the CDP position PDA.
 *
 * Seeds: ["cdp-position", sssMint, owner]
 */
function deriveCdpPositionPda(sssMint, owner, programId) {
    return web3_js_1.PublicKey.findProgramAddressSync([exports.CDP_POSITION_SEED, sssMint.toBuffer(), owner.toBuffer()], programId);
}
/**
 * Derive the CollateralVault PDA.
 *
 * Seeds: ["cdp-collateral-vault", sssMint, owner, collateralMint]
 */
function deriveCollateralVaultPda(sssMint, owner, collateralMint, programId) {
    return web3_js_1.PublicKey.findProgramAddressSync([
        exports.COLLATERAL_VAULT_SEED,
        sssMint.toBuffer(),
        owner.toBuffer(),
        collateralMint.toBuffer(),
    ], programId);
}
/**
 * Derive the CollateralConfig PDA.
 *
 * Seeds: ["collateral-config", sssMint, collateralMint]
 */
function deriveCollateralConfigPda(sssMint, collateralMint, programId) {
    return web3_js_1.PublicKey.findProgramAddressSync([
        exports.COLLATERAL_CONFIG_SEED,
        sssMint.toBuffer(),
        collateralMint.toBuffer(),
    ], programId);
}
/**
 * Derive the StablecoinConfig PDA.
 *
 * Seeds: ["stablecoin-config", sssMint]
 */
function deriveStablecoinConfigPda(sssMint, programId) {
    return web3_js_1.PublicKey.findProgramAddressSync([exports.STABLECOIN_CONFIG_SEED, sssMint.toBuffer()], programId);
}
// ─── Pure Math ────────────────────────────────────────────────────────────────
/**
 * Calculate liquidation amounts for a given CDP position.
 *
 * This is a pure utility — it does NOT call the network.
 * Use it to simulate how much to pass as `minCollateralAmount` or `partialDebtAmount`.
 *
 * @example
 * ```ts
 * const result = calcLiquidationAmount({
 *   totalDebtUnits: 1_000_000n,    // 1 SSS (6 decimals)
 *   collateralUnits: 1_500_000n,   // 1.5 SOL (6 decimals)
 *   collateralPriceUsd: 100.0,     // $100 per SOL
 *   liquidationBonusBps: 500,       // 5%
 * });
 * // result.fullDebtToBurn === 1_000_000n
 * // result.totalCollateralToLiquidator === some bigint
 * ```
 */
function calcLiquidationAmount(params) {
    const { totalDebtUnits, collateralUnits, collateralPriceUsd, collateralDecimals = 6, sssDecimals = 6, liquidationBonusBps = exports.DEFAULT_LIQUIDATION_BONUS_BPS, } = params;
    const collateralScale = 10 ** collateralDecimals;
    const sssScale = 10 ** sssDecimals;
    // Collateral value in USD (as float)
    const collateralValueUsd = (Number(collateralUnits) / collateralScale) * collateralPriceUsd;
    const debtValueUsd = Number(totalDebtUnits) / sssScale;
    // ── Full liquidation ──────────────────────────────────────────────────────
    const fullDebtToBurn = totalDebtUnits;
    // Collateral owed = debt / price, expressed in collateral native units
    const collateralPerUsd = collateralScale / collateralPriceUsd;
    const rawSeized = Math.floor(debtValueUsd * collateralPerUsd);
    const fullCollateralSeized = BigInt(rawSeized);
    const bonus = BigInt(Math.floor((Number(fullCollateralSeized) * liquidationBonusBps) / exports.BPS_DENOMINATOR));
    const liquidationBonus = bonus;
    const totalCollateralToLiquidator = fullCollateralSeized + liquidationBonus <= collateralUnits
        ? fullCollateralSeized + liquidationBonus
        : collateralUnits; // capped at vault balance
    // ── Partial liquidation ───────────────────────────────────────────────────
    // Minimum healthy ratio: 15 000 bps = 150%
    const MIN_RATIO_BPS = 15000;
    // Current ratio in bps
    const currentRatioBps = debtValueUsd > 0
        ? Math.floor((collateralValueUsd / debtValueUsd) * exports.BPS_DENOMINATOR)
        : Number.MAX_SAFE_INTEGER;
    let partialDebtToBurn = 0n;
    let partialCollateralSeized = 0n;
    if (currentRatioBps < exports.LIQUIDATION_THRESHOLD_BPS) {
        // How much debt must be burned to restore the position to MIN_RATIO_BPS?
        // collateralValueUsd >= targetRatio * (debt - debtBurned) / BPS
        // => debtBurned >= debt - collateralValueUsd * BPS / targetRatio
        const targetDebtUsd = (collateralValueUsd * exports.BPS_DENOMINATOR) / MIN_RATIO_BPS;
        const debtToBurnUsd = Math.max(0, debtValueUsd - targetDebtUsd);
        const debtToBurnUnits = BigInt(Math.ceil(debtToBurnUsd * sssScale));
        partialDebtToBurn =
            debtToBurnUnits < totalDebtUnits ? debtToBurnUnits : totalDebtUnits;
        const partialRawSeized = Math.floor(debtToBurnUsd * collateralPerUsd);
        const partialBonus = Math.floor((partialRawSeized * liquidationBonusBps) / exports.BPS_DENOMINATOR);
        const total = BigInt(partialRawSeized + partialBonus);
        partialCollateralSeized =
            total <= collateralUnits ? total : collateralUnits;
    }
    return {
        fullDebtToBurn,
        fullCollateralSeized,
        liquidationBonus,
        totalCollateralToLiquidator,
        partialDebtToBurn,
        partialCollateralSeized,
    };
}
// ─── Module Class ─────────────────────────────────────────────────────────────
/**
 * MultiCollateralLiquidationModule — SDK wrapper for SSS-100.
 *
 * Requires a loaded `Program` instance from `@coral-xyz/anchor` and
 * an `AnchorProvider` with a signer wallet.
 *
 * @example
 * ```ts
 * import { MultiCollateralLiquidationModule } from './MultiCollateralLiquidationModule';
 * import { Program, AnchorProvider } from '@coral-xyz/anchor';
 *
 * const mod = new MultiCollateralLiquidationModule(program, provider);
 * const liquidatable = await mod.fetchLiquidatableCDPs(sssMint, priceFeedMap);
 * for (const cdp of liquidatable) {
 *   const sig = await mod.liquidate({
 *     sssMint,
 *     cdpOwner: cdp.owner,
 *     collateralMint: cdp.collateralMint,
 *     pythPriceFeed: priceFeedMap[cdp.collateralMint.toBase58()],
 *     minCollateralAmount: 0n,
 *   });
 * }
 * ```
 */
class MultiCollateralLiquidationModule {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    program, provider) {
        this.program = program;
        this.provider = provider;
        // ── Convenience re-exports ────────────────────────────────────────────────
        /** Pure math helper — does not call the network. */
        this.calcLiquidationAmount = calcLiquidationAmount;
    }
    /** The on-chain program ID for PDA derivation. */
    get programId() {
        return this.program.programId;
    }
    // ── PDA convenience wrappers ──────────────────────────────────────────────
    cdpPositionPda(sssMint, owner) {
        return deriveCdpPositionPda(sssMint, owner, this.programId)[0];
    }
    collateralVaultPda(sssMint, owner, collateralMint) {
        return deriveCollateralVaultPda(sssMint, owner, collateralMint, this.programId)[0];
    }
    collateralConfigPda(sssMint, collateralMint) {
        return deriveCollateralConfigPda(sssMint, collateralMint, this.programId)[0];
    }
    // ── fetchLiquidatableCDPs ─────────────────────────────────────────────────
    /**
     * Fetch all CDP positions for a given SSS-3 mint and return those that are
     * below the liquidation threshold.
     *
     * `priceFeedMap` — a map from collateral mint base58 → current USD price.
     * In production this would be populated from Pyth Hermes or a cached feed.
     *
     * @param sssMint   The SSS-3 stablecoin mint.
     * @param priceFeedMap  Map of collateralMint.toBase58() → USD price per native unit.
     * @returns Array of `LiquidatableCDP`, sorted by health (worst first).
     */
    async fetchLiquidatableCDPs(sssMint, priceFeedMap) {
        // Fetch all CdpPosition accounts for this sssMint
        const positions = await this.program.account['cdpPosition'].all([
            {
                memcmp: {
                    offset: 8 + 32, // discriminator(8) + config pubkey(32) → sssMint at offset 40
                    bytes: sssMint.toBase58(),
                },
            },
        ]);
        const results = [];
        for (const pos of positions) {
            const account = pos.account;
            const owner = account.owner;
            const collateralMint = account.collateral_mint;
            const debtAmount = BigInt(account.debt_amount.toString());
            const accruedFees = BigInt(account.accrued_fees.toString());
            const totalDebt = debtAmount + accruedFees;
            if (totalDebt === 0n)
                continue; // no debt — not liquidatable
            const priceKey = collateralMint.toBase58();
            const collateralPriceUsd = priceFeedMap[priceKey];
            if (collateralPriceUsd === undefined)
                continue; // no price feed — skip
            // Fetch vault balance
            const vaultPda = this.collateralVaultPda(sssMint, owner, collateralMint);
            let collateralDeposited = 0n;
            try {
                const vault = await this.program.account['collateralVault'].fetch(vaultPda);
                collateralDeposited = BigInt(vault.deposited_amount.toString());
            }
            catch {
                // vault may not exist yet — skip
                continue;
            }
            // Calculate ratio
            const debtUsd = Number(totalDebt) / 1e6;
            const collateralUsd = (Number(collateralDeposited) / 1e6) * collateralPriceUsd;
            const currentRatioBps = debtUsd > 0
                ? Math.floor((collateralUsd / debtUsd) * exports.BPS_DENOMINATOR)
                : exports.BPS_DENOMINATOR * 999;
            const isLiquidatable = currentRatioBps < exports.LIQUIDATION_THRESHOLD_BPS;
            const { partialCollateralSeized } = calcLiquidationAmount({
                totalDebtUnits: totalDebt,
                collateralUnits: collateralDeposited,
                collateralPriceUsd,
            });
            results.push({
                cdpPositionPda: pos.publicKey,
                owner,
                sssMint,
                collateralMint,
                debtAmount,
                accruedFees,
                totalDebt,
                collateralDeposited,
                collateralPriceUsd,
                currentRatioBps,
                isLiquidatable,
                maxPartialCollateral: partialCollateralSeized,
            });
        }
        // Return all positions but sort liquidatable ones first (worst health first)
        return results
            .filter((r) => r.isLiquidatable)
            .sort((a, b) => a.currentRatioBps - b.currentRatioBps);
    }
    // ── liquidate ─────────────────────────────────────────────────────────────
    /**
     * Execute liquidation of an undercollateralised CDP position.
     *
     * Wraps the on-chain `cdp_liquidate_v2` instruction (SSS-100).
     *
     * @param params  See `LiquidateParams`.
     * @returns Transaction signature.
     */
    async liquidate(params) {
        const { sssMint, cdpOwner, collateralMint, pythPriceFeed, minCollateralAmount, debtToRepay = 0n, collateralIsToken2022 = false, liquidatorSssAccount, liquidatorCollateralAccount, } = params;
        const liquidator = this.provider.wallet.publicKey;
        const [configPda] = deriveStablecoinConfigPda(sssMint, this.programId);
        const [cdpPositionPda] = deriveCdpPositionPda(sssMint, cdpOwner, this.programId);
        const [collateralVaultPda] = deriveCollateralVaultPda(sssMint, cdpOwner, collateralMint, this.programId);
        const [collateralConfigPda] = deriveCollateralConfigPda(sssMint, collateralMint, this.programId);
        // Derive vault token account (owned by collateralVaultPda)
        const collateralTokenProgram = collateralIsToken2022
            ? spl_token_1.TOKEN_2022_PROGRAM_ID
            : spl_token_1.TOKEN_PROGRAM_ID;
        const vaultTokenAccount = (0, spl_token_1.getAssociatedTokenAddressSync)(collateralMint, collateralVaultPda, true, collateralTokenProgram);
        const liquidatorSss = liquidatorSssAccount ??
            (0, spl_token_1.getAssociatedTokenAddressSync)(sssMint, liquidator, false, spl_token_1.TOKEN_2022_PROGRAM_ID);
        const liquidatorCollateral = liquidatorCollateralAccount ??
            (0, spl_token_1.getAssociatedTokenAddressSync)(collateralMint, liquidator, false, collateralTokenProgram);
        // SSS-100: cdp_liquidate_v2(debt_to_repay: u64, min_collateral_amount: u64)
        return this.program.methods
            .cdpLiquidateV2(new anchor_1.BN(debtToRepay.toString()), new anchor_1.BN(minCollateralAmount.toString()))
            .accountsPartial({
            liquidator,
            config: configPda,
            sssMint,
            liquidatorSssAccount: liquidatorSss,
            cdpPosition: cdpPositionPda,
            cdpOwner,
            collateralVault: collateralVaultPda,
            collateralMint,
            vaultTokenAccount,
            liquidatorCollateralAccount: liquidatorCollateral,
            collateralConfig: collateralConfigPda,
            pythPriceFeed,
            sssTokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            collateralTokenProgram,
        })
            .rpc();
    }
    // ── Event parsing ─────────────────────────────────────────────────────────
    /**
     * Parse a `CollateralLiquidated` event from an Anchor program event listener
     * or `getParsedTransaction` log output.
     *
     * Usage with Anchor event listener:
     * ```ts
     * program.addEventListener('CollateralLiquidated', (raw) => {
     *   const evt = mod.parseCollateralLiquidatedEvent(raw);
     *   console.log('liquidated', evt.cdpOwner.toBase58(), 'debtBurned', evt.debtBurned);
     * });
     * ```
     *
     * @param raw   The raw event object emitted by the Anchor listener.
     * @returns     A strongly-typed `CollateralLiquidatedEvent`.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    parseCollateralLiquidatedEvent(raw) {
        return {
            mint: raw.mint instanceof web3_js_1.PublicKey ? raw.mint : new web3_js_1.PublicKey(raw.mint),
            collateralMint: raw.collateralMint instanceof web3_js_1.PublicKey
                ? raw.collateralMint
                : new web3_js_1.PublicKey(raw.collateralMint),
            cdpOwner: raw.cdpOwner instanceof web3_js_1.PublicKey
                ? raw.cdpOwner
                : new web3_js_1.PublicKey(raw.cdpOwner),
            liquidator: raw.liquidator instanceof web3_js_1.PublicKey
                ? raw.liquidator
                : new web3_js_1.PublicKey(raw.liquidator),
            debtBurned: BigInt(raw.debtBurned?.toString() ?? raw.debt_burned?.toString() ?? '0'),
            collateralSeized: BigInt(raw.collateralSeized?.toString() ?? raw.collateral_seized?.toString() ?? '0'),
            ratioBeforeBps: BigInt(raw.ratioBeforeBps?.toString() ?? raw.ratio_before_bps?.toString() ?? '0'),
            partial: Boolean(raw.partial),
            bonusBps: Number(raw.bonusBps ?? raw.bonus_bps ?? 0),
        };
    }
}
exports.MultiCollateralLiquidationModule = MultiCollateralLiquidationModule;
//# sourceMappingURL=MultiCollateralLiquidationModule.js.map