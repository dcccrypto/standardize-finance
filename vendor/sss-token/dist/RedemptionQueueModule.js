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
exports.RedemptionQueueModule = exports.FLAG_REDEMPTION_QUEUE = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the Redemption Queue feature (SSS).
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, the redemption
 * queue is active.  Users can enqueue stable-token redemptions, and keepers
 * process them in strict FIFO order after the mandatory delay.
 *
 * Matches `FLAG_REDEMPTION_QUEUE` in the Anchor program (bit 23 = 0x800000).
 *
 * @example
 * ```ts
 * const active = featureFlags.isFeatureFlagSet(mint, FLAG_REDEMPTION_QUEUE);
 * ```
 */
exports.FLAG_REDEMPTION_QUEUE = 1n << 23n; // 0x800000
// ─── RedemptionQueueModule ────────────────────────────────────────────────────
/**
 * RedemptionQueueModule — SDK client for the SSS Redemption Queue system.
 *
 * Wraps the following Anchor instructions:
 * - `init_redemption_queue`   — Authority initialises the queue PDA.
 * - `enqueue_redemption`      — User locks stable tokens into a per-entry escrow.
 * - `process_redemption`      — Keeper processes a queued entry after min_delay_slots.
 * - `cancel_redemption`       — Owner cancels their pending redemption entry.
 * - `update_redemption_queue` — Authority updates queue parameters.
 * - `compact_redemption_head` — Permissionless: advance queue head past cancelled entries.
 *
 * ## Workflow
 * 1. Admin calls `initRedemptionQueue` once (requires `FLAG_REDEMPTION_QUEUE` set).
 * 2. Users call `enqueueRedemption` to lock stable tokens and join the queue.
 * 3. After `min_delay_slots`, a keeper calls `processRedemption` for each entry.
 * 4. Users may call `cancelRedemption` to reclaim their stable tokens.
 * 5. If a head entry is cancelled/fulfilled and blocking the queue, anyone can
 *    call `compactRedemptionHead` to advance the pointer.
 *
 * @example
 * ```ts
 * import { RedemptionQueueModule, FLAG_REDEMPTION_QUEUE } from '@sss/sdk';
 *
 * const rq = new RedemptionQueueModule(provider, programId);
 *
 * // 1. Init (admin)
 * await rq.initRedemptionQueue({ mint });
 *
 * // 2. User enqueues
 * await rq.enqueueRedemption({ mint, amount: new BN(1_000_000), userStableAta, stableMint, tokenProgram });
 *
 * // 3. Keeper processes (after delay)
 * await rq.processRedemption({ mint, queueIndex: new BN(0), reserveVault, reserveVaultAuthority, userCollateralAta, stableMint, collateralMint, tokenProgram });
 *
 * // 4. Compact stale head (permissionless)
 * await rq.compactRedemptionHead({ mint, headIndex: new BN(0) });
 * ```
 */
class RedemptionQueueModule {
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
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
     */
    getConfigPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([RedemptionQueueModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `RedemptionQueue` PDA for the given mint.
     *
     * Seeds: `[b"redemption-queue", config_pubkey]`
     */
    getRedemptionQueuePda(mint) {
        const [config] = this.getConfigPda(mint);
        return web3_js_1.PublicKey.findProgramAddressSync([RedemptionQueueModule.REDEMPTION_QUEUE_SEED, config.toBuffer()], this.programId);
    }
    /**
     * Derive a `RedemptionEntry` PDA for a specific queue index.
     *
     * Seeds: `[b"redemption-entry", config_pubkey, queue_index.to_le_bytes()]`
     */
    getRedemptionEntryPda(mint, queueIndex) {
        const [config] = this.getConfigPda(mint);
        const idxBuf = Buffer.alloc(8);
        idxBuf.writeBigUInt64LE(BigInt(queueIndex.toString()), 0);
        return web3_js_1.PublicKey.findProgramAddressSync([RedemptionQueueModule.REDEMPTION_ENTRY_SEED, config.toBuffer(), idxBuf], this.programId);
    }
    /**
     * Derive the per-entry escrow token account PDA for a specific queue index.
     *
     * Seeds: `[b"queue-escrow", config_pubkey, queue_index.to_le_bytes()]`
     */
    getEscrowStablePda(mint, queueIndex) {
        const [config] = this.getConfigPda(mint);
        const idxBuf = Buffer.alloc(8);
        idxBuf.writeBigUInt64LE(BigInt(queueIndex.toString()), 0);
        return web3_js_1.PublicKey.findProgramAddressSync([RedemptionQueueModule.QUEUE_ESCROW_SEED, config.toBuffer(), idxBuf], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Initialise the `RedemptionQueue` PDA for this mint.
     *
     * Calls `init_redemption_queue` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.  Requires `FLAG_REDEMPTION_QUEUE` to be set first.
     *
     * @param params  `{ mint }`
     * @returns       Transaction signature.
     */
    async initRedemptionQueue(params) {
        const { mint } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        return program.methods
            .initRedemptionQueue()
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Enqueue a redemption request.
     *
     * Caller locks `amount` stable tokens into a per-entry escrow and records
     * the slot for front-run protection.  Calls `enqueue_redemption`.
     *
     * @param params  `{ mint, amount, userStableAta, stableMint, tokenProgram }`
     * @returns       Transaction signature.
     */
    async enqueueRedemption(params) {
        const { mint, amount, userStableAta, stableMint, tokenProgram } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        // escrow_stable and redemption_entry PDAs are derived from queue_tail
        // on-chain (via account constraint), so we pass them as PDAs derived
        // from queue_tail at call time — Anchor resolves them automatically
        // when accounts are passed by key.  We pass the PDA keys directly so
        // the client signs the correct transaction.
        const SLOT_HASHES = new web3_js_1.PublicKey('SysvarS1otHashes111111111111111111111111111');
        return program.methods
            .enqueueRedemption(new anchor_1.BN(amount.toString()))
            .accounts({
            user: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
            userStableAta,
            stableMint,
            slotHashes: SLOT_HASHES,
            tokenProgram,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Process a queued redemption entry.
     *
     * Keeper calls this after `min_delay_slots` have elapsed.  Releases
     * collateral to the redeemer and pays the keeper reward in lamports.
     * Calls `process_redemption`.
     *
     * @param params  Full set of accounts required by the instruction.
     * @returns       Transaction signature.
     */
    async processRedemption(params) {
        const { mint, queueIndex, reserveVault, reserveVaultAuthority, userCollateralAta, stableMint, collateralMint, tokenProgram, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        const [redemptionEntry] = this.getRedemptionEntryPda(mint, queueIndex);
        const [escrowStable] = this.getEscrowStablePda(mint, queueIndex);
        return program.methods
            .processRedemption(new anchor_1.BN(queueIndex.toString()))
            .accounts({
            keeper: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
            redemptionEntry,
            escrowStable,
            reserveVault,
            reserveVaultAuthority,
            userCollateralAta,
            stableMint,
            collateralMint,
            tokenProgram,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Cancel a pending redemption entry.
     *
     * Only the original redeemer (owner) may cancel.  Returns locked stable
     * tokens to the caller.  Calls `cancel_redemption`.
     *
     * @param params  `{ mint, queueIndex, userStableAta, stableMint, tokenProgram }`
     * @returns       Transaction signature.
     */
    async cancelRedemption(params) {
        const { mint, queueIndex, userStableAta, stableMint, tokenProgram } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        const [redemptionEntry] = this.getRedemptionEntryPda(mint, queueIndex);
        const [escrowStable] = this.getEscrowStablePda(mint, queueIndex);
        return program.methods
            .cancelRedemption(new anchor_1.BN(queueIndex.toString()))
            .accounts({
            owner: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
            redemptionEntry,
            escrowStable,
            userStableAta,
            stableMint,
            tokenProgram,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Update `RedemptionQueue` parameters (authority-only).
     *
     * All fields are `Option<T>`: pass `null` or omit to leave unchanged.
     * Calls `update_redemption_queue`.
     *
     * @param params  `{ mint, minDelaySlots?, maxQueueDepth?, maxRedemptionPerSlotBps?, keeperRewardLamports? }`
     * @returns       Transaction signature.
     */
    async updateRedemptionQueue(params) {
        const { mint, minDelaySlots = null, maxQueueDepth = null, maxRedemptionPerSlotBps = null, keeperRewardLamports = null, } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        return program.methods
            .updateRedemptionQueue(minDelaySlots != null ? new anchor_1.BN(minDelaySlots.toString()) : null, maxQueueDepth != null ? new anchor_1.BN(maxQueueDepth.toString()) : null, maxRedemptionPerSlotBps ?? null, keeperRewardLamports != null ? new anchor_1.BN(keeperRewardLamports.toString()) : null)
            .accounts({
            authority: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Advance the queue head past a cancelled or fulfilled entry.
     *
     * Permissionless — any caller (keeper) may call this to unblock the strict-FIFO
     * queue when the head entry has been cancelled or already fulfilled.
     * Calls `compact_redemption_head`.
     *
     * @param params  `{ mint, headIndex }`
     * @returns       Transaction signature.
     */
    async compactRedemptionHead(params) {
        const { mint, headIndex } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [redemptionQueue] = this.getRedemptionQueuePda(mint);
        const [headEntry] = this.getRedemptionEntryPda(mint, headIndex);
        return program.methods
            .compactRedemptionHead(new anchor_1.BN(headIndex.toString()))
            .accounts({
            caller: this.provider.wallet.publicKey,
            config,
            redemptionQueue,
            headEntry,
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
exports.RedemptionQueueModule = RedemptionQueueModule;
RedemptionQueueModule.CONFIG_SEED = Buffer.from('stablecoin-config');
RedemptionQueueModule.REDEMPTION_QUEUE_SEED = Buffer.from('redemption-queue');
RedemptionQueueModule.REDEMPTION_ENTRY_SEED = Buffer.from('redemption-entry');
RedemptionQueueModule.QUEUE_ESCROW_SEED = Buffer.from('queue-escrow');
//# sourceMappingURL=RedemptionQueueModule.js.map