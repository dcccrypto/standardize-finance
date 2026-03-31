"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminTimelockModule = exports.DEFAULT_ADMIN_TIMELOCK_DELAY = exports.ADMIN_OP_CLEAR_FEATURE_FLAG = exports.ADMIN_OP_SET_FEATURE_FLAG = exports.ADMIN_OP_TRANSFER_AUTHORITY = exports.ADMIN_OP_NONE = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
const error_1 = require("./error");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Operation kind: no pending operation.
 * SSS-085: matches `ADMIN_OP_NONE` in the Anchor program.
 */
exports.ADMIN_OP_NONE = 0;
/**
 * Operation kind: transfer authority to a new pubkey.
 * SSS-085: matches `ADMIN_OP_TRANSFER_AUTHORITY` in the Anchor program.
 */
exports.ADMIN_OP_TRANSFER_AUTHORITY = 1;
/**
 * Operation kind: set one or more feature-flag bits.
 * SSS-085: matches `ADMIN_OP_SET_FEATURE_FLAG` in the Anchor program.
 */
exports.ADMIN_OP_SET_FEATURE_FLAG = 2;
/**
 * Operation kind: clear one or more feature-flag bits.
 * SSS-085: matches `ADMIN_OP_CLEAR_FEATURE_FLAG` in the Anchor program.
 */
exports.ADMIN_OP_CLEAR_FEATURE_FLAG = 3;
/**
 * Default minimum timelock delay in slots (432 000 slots ≈ 2 Solana epochs ≈ 2 days).
 * SSS-085: matches `DEFAULT_ADMIN_TIMELOCK_DELAY` in the Anchor program.
 */
exports.DEFAULT_ADMIN_TIMELOCK_DELAY = 432000n;
// ─── Module ───────────────────────────────────────────────────────────────────
/**
 * SDK module for SSS-085 Admin Timelock operations.
 *
 * Critical single-authority admin operations (authority transfer, feature-flag
 * changes) are protected by a mandatory on-chain delay (default ≈ 2 days).
 * This prevents a compromised key from instantly draining the protocol.
 *
 * **Lifecycle**
 * 1. Authority calls `proposeTimelockedOp` — stores op + mature slot on-chain.
 * 2. After `matureSlot` is reached, authority calls `executeTimelockedOp`.
 * 3. Authority may call `cancelTimelockedOp` at any time before execution.
 *
 * @example
 * ```ts
 * import { AdminTimelockModule, ADMIN_OP_TRANSFER_AUTHORITY } from './AdminTimelockModule';
 *
 * const timelock = new AdminTimelockModule(provider, program);
 *
 * // Propose transferring authority to a new key (will mature ~2 days later)
 * await timelock.proposeTimelockedOp({
 *   mint,
 *   opKind: ADMIN_OP_TRANSFER_AUTHORITY,
 *   param: 0n,
 *   target: newAuthority,
 * });
 *
 * // Later, once the timelock matures
 * await timelock.executeTimelockedOp({ mint });
 * ```
 */
class AdminTimelockModule {
    constructor(provider, 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    program) {
        this.provider = provider;
        this.program = program;
    }
    // ─── PDA helpers ─────────────────────────────────────────────────────────
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     * Seeds: `[b"stablecoin-config", mint]`
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([AdminTimelockModule.CONFIG_SEED, mint.toBuffer()], this.program.programId);
    }
    /**
     * Propose a timelocked admin operation.
     *
     * Overwrites any existing pending operation (only one pending op at a time).
     * The operation will mature after `config.admin_timelock_delay` slots
     * (default: {@link DEFAULT_ADMIN_TIMELOCK_DELAY}).
     *
     * @returns Transaction signature.
     * @throws {SSSError} If `opKind` is `ADMIN_OP_NONE` (0) — a no-op proposal
     *   locks out all admin operations for ~2 days without doing anything useful.
     * @throws If `opKind` is not one of the three valid operation kinds.
     */
    async proposeTimelockedOp(params) {
        const { mint, opKind, param, target } = params;
        // F-2 guard: ADMIN_OP_NONE (0) must never be proposed. It creates a pending
        // no-op that blocks all other admin operations for the full timelock delay
        // (~2 days) without any observable effect. This is a denial-of-service
        // vector — an attacker (or misconfigured caller) can grief the protocol by
        // repeatedly proposing ADMIN_OP_NONE ops.
        if (opKind === exports.ADMIN_OP_NONE) {
            throw new error_1.SSSError('proposeTimelockedOp: opKind must not be ADMIN_OP_NONE (0). ' +
                'Use ADMIN_OP_TRANSFER_AUTHORITY (1), ADMIN_OP_SET_FEATURE_FLAG (2), ' +
                'or ADMIN_OP_CLEAR_FEATURE_FLAG (3).', 400);
        }
        const [config] = this.getConfigPda(mint);
        return this.program.methods
            .proposeTimelockedOp(opKind, new anchor_1.BN(param.toString()), target)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc();
    }
    /**
     * @deprecated Use {@link proposeTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    async proposeTimelockOp(params) {
        return this.proposeTimelockedOp(params);
    }
    /**
     * Execute the pending timelocked admin operation.
     *
     * Requires that `clock.slot >= config.admin_op_mature_slot`.
     * Clears the pending operation on success.
     *
     * @returns Transaction signature.
     * @throws `TimelockNotMature` if the delay has not elapsed.
     * @throws `NoTimelockPending` if no operation is pending.
     */
    async executeTimelockedOp(params) {
        const [config] = this.getConfigPda(params.mint);
        return this.program.methods
            .executeTimelockedOp()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint: params.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc();
    }
    /**
     * @deprecated Use {@link executeTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    async executeTimelockOp(params) {
        return this.executeTimelockedOp(params);
    }
    /**
     * Cancel the pending timelocked admin operation.
     * Safe to call at any time before execution.
     *
     * @returns Transaction signature.
     * @throws `NoTimelockPending` if no operation is pending.
     */
    async cancelTimelockedOp(params) {
        const [config] = this.getConfigPda(params.mint);
        return this.program.methods
            .cancelTimelockedOp()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint: params.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc();
    }
    /**
     * @deprecated Use {@link cancelTimelockedOp} instead.
     * @internal Alias kept for backward compatibility.
     */
    async cancelTimelockOp(params) {
        return this.cancelTimelockedOp(params);
    }
    /**
     * Register the expected Pyth price feed for an SSS-3 stablecoin (SSS-085 Fix 1).
     *
     * After setting, `cdp_borrow_stable` and `cdp_liquidate` will reject any
     * price-feed account that does not match `feed`, blocking price-feed
     * substitution attacks.
     *
     * @returns Transaction signature.
     */
    async setPythFeed(params) {
        const [config] = this.getConfigPda(params.mint);
        return this.program.methods
            .setPythFeed(params.feed)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            mint: params.mint,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc();
    }
    /**
     * Read the pending timelock operation from an already-fetched config account.
     *
     * @param config — Decoded `StablecoinConfig` account data.
     * @returns A structured {@link PendingTimelockOp}.
     *
     * @example
     * ```ts
     * const config = await program.account.stablecoinConfig.fetch(configPda);
     * const pending = timelock.decodePendingOp(config);
     * if (pending.isPending) {
     *   console.log('matures at slot', pending.matureSlot);
     * }
     * ```
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    decodePendingOp(config) {
        const opKind = config.adminOpKind;
        return {
            opKind,
            param: BigInt(config.adminOpParam?.toString() ?? '0'),
            target: config.adminOpTarget,
            matureSlot: BigInt(config.adminOpMatureSlot?.toString() ?? '0'),
            isPending: opKind !== exports.ADMIN_OP_NONE,
        };
    }
}
exports.AdminTimelockModule = AdminTimelockModule;
AdminTimelockModule.CONFIG_SEED = Buffer.from('stablecoin-config');
//# sourceMappingURL=AdminTimelockModule.js.map