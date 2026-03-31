"use strict";
/**
 * SSS-111: Probabilistic Balance Standard (PBS) TypeScript SDK Module
 *
 * Wraps the on-chain `commit_probabilistic`, `prove_and_resolve`,
 * `partial_resolve`, and `expire_and_refund` instructions introduced in
 * SSS-109.
 *
 * ProbabilisticVault PDA seeds: [b"pbs-vault", config, commitment_id_le8]
 * Feature flag: FLAG_PROBABILISTIC_MONEY (1 << 20) must be set on StablecoinConfig.
 *
 * @example
 * ```ts
 * import { ProbabilisticModule } from '@sss/sdk';
 * import { createHash } from 'crypto';
 *
 * const pbs = new ProbabilisticModule(provider, programId);
 * const conditionHash = createHash('sha256').update('task: summarize X').digest();
 *
 * const { commitmentId, txSig } = await pbs.commitProbabilistic({
 *   amount: new BN(10_000_000),  // 10 USDC (6 decimals)
 *   conditionHash,
 *   expirySlot: new BN(currentSlot + 1000),
 *   claimant: agentBPubkey,
 * });
 *
 * // Later — claimant proves and releases funds:
 * const txSig2 = await pbs.proveAndResolve(commitmentId, conditionHash);
 * ```
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProbabilisticModule = exports.VaultStatus = exports.PBS_CONFIG_SEED = exports.PBS_VAULT_SEED = exports.FLAG_PROBABILISTIC_MONEY = void 0;
exports.derivePbsConfigPda = derivePbsConfigPda;
exports.derivePbsVaultPda = derivePbsVaultPda;
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
const FeatureFlagsModule_1 = require("./FeatureFlagsModule");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the probabilistic money feature.
 *
 * Matches `FLAG_PROBABILISTIC_MONEY` in `state.rs` (bit 20 = 1 << 20).
 *
 * AUDIT3-B finding: prior value was `1n << 6n` (0x40) which matched
 * FLAG_TRAVEL_RULE (bit 6), not the actual on-chain constant (bit 20).
 * Any SDK call that checked this flag would silently pass/fail based on
 * the wrong flag bit.
 */
exports.FLAG_PROBABILISTIC_MONEY = 1n << 20n; // 0x0010_0000 — matches state.rs
/** PDA seed for ProbabilisticVault accounts. */
exports.PBS_VAULT_SEED = Buffer.from('pbs-vault');
/** PDA seed for StablecoinConfig (shared with other modules). */
exports.PBS_CONFIG_SEED = Buffer.from('stablecoin-config');
// ─── Anchor discriminators ────────────────────────────────────────────────────
// SHA-256("global:<instruction_name>")[0..8]
const DISC_COMMIT_PROBABILISTIC = Buffer.from([0x73, 0xd6, 0x78, 0xd4, 0x71, 0x95, 0x76, 0xf2]);
const DISC_PROVE_AND_RESOLVE = Buffer.from([0x1f, 0x67, 0xa9, 0xb8, 0x5d, 0xdc, 0x33, 0x65]);
const DISC_PARTIAL_RESOLVE = Buffer.from([0xc4, 0x95, 0x70, 0xd2, 0xab, 0xc2, 0x7d, 0x85]);
const DISC_EXPIRE_AND_REFUND = Buffer.from([0x81, 0x82, 0x5b, 0xe0, 0xde, 0xe6, 0xb7, 0x86]);
// ─── Types ────────────────────────────────────────────────────────────────────
/**
 * Lifecycle status of a ProbabilisticVault.
 * Mirrors `VaultStatus` in the Anchor program.
 */
var VaultStatus;
(function (VaultStatus) {
    VaultStatus[VaultStatus["Pending"] = 0] = "Pending";
    VaultStatus[VaultStatus["Resolved"] = 1] = "Resolved";
    VaultStatus[VaultStatus["Expired"] = 2] = "Expired";
    VaultStatus[VaultStatus["PartiallyResolved"] = 3] = "PartiallyResolved";
})(VaultStatus || (exports.VaultStatus = VaultStatus = {}));
// ─── PDA helpers ──────────────────────────────────────────────────────────────
/**
 * Derive the `StablecoinConfig` PDA for a given mint.
 *
 * Seeds: `[b"stablecoin-config", mint]`
 */
function derivePbsConfigPda(mint, programId) {
    return web3_js_1.PublicKey.findProgramAddressSync([exports.PBS_CONFIG_SEED, mint.toBuffer()], programId);
}
/**
 * Derive the `ProbabilisticVault` PDA for a given config + commitment id.
 *
 * Seeds: `[b"pbs-vault", config, commitment_id_le8]`
 */
function derivePbsVaultPda(config, commitmentId, programId) {
    const idBuf = Buffer.alloc(8);
    idBuf.writeBigUInt64LE(BigInt(commitmentId.toString()));
    return web3_js_1.PublicKey.findProgramAddressSync([exports.PBS_VAULT_SEED, config.toBuffer(), idBuf], programId);
}
// ─── ProbabilisticModule ──────────────────────────────────────────────────────
/**
 * SDK wrapper for the SSS-109 Probabilistic Balance Standard on-chain program.
 *
 * Requires the `FLAG_PROBABILISTIC_MONEY` feature flag (`1 << 20`) to be set
 * on the `StablecoinConfig` PDA at initialize time.
 */
class ProbabilisticModule {
    constructor(provider, programId) {
        this.provider = provider;
        this.programId = programId;
    }
    // ─── Write: commitProbabilistic ─────────────────────────────────────────
    /**
     * Lock stablecoin tokens in a `ProbabilisticVault` PDA conditioned on a
     * hash-based proof.
     *
     * The issuer transfers `amount` tokens from `issuerTokenAccount` to
     * `escrowTokenAccount` (owned by the vault PDA). The claimant can later call
     * `proveAndResolve` to release the full amount, `partialResolve` for a
     * partial release, or anyone can call `expireAndRefund` after `expirySlot`.
     *
     * @param params - See {@link CommitProbabilisticParams}.
     * @returns `{ commitmentId, txSig }` — the commitment id and transaction sig.
     * @throws When `amount` is zero.
     * @throws When `expirySlot` is not in the future.
     * @throws When `conditionHash` is not 32 bytes.
     */
    async commitProbabilistic(params) {
        const { mint, amount, conditionHash, expirySlot, claimant, commitmentId, escrowTokenAccount, tokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        if (amount.lten(0))
            throw new Error('amount must be > 0');
        if (conditionHash.length !== 32)
            throw new Error('conditionHash must be 32 bytes');
        // SSS-114 M-002: guard against obviously invalid expirySlot values.
        // The on-chain program enforces expiry_slot > clock.slot, but catching it
        // here gives a clear SDK error instead of an opaque program revert.
        // TIP: fetch the current slot first:
        //   const slot = await provider.connection.getSlot();
        //   expirySlot = new BN(slot + 1000);
        if (expirySlot.lten(0))
            throw new Error('expirySlot must be a positive slot number (must be > current on-chain slot)');
        // AUDIT3-B: guard — verify FLAG_PROBABILISTIC_MONEY (bit 20) is set on-chain
        // before building the transaction. Without this guard, callers that haven't
        // enabled PBS get an opaque program revert rather than a clear SDK error.
        const ff = new FeatureFlagsModule_1.FeatureFlagsModule(this.provider, this.programId);
        const pbsEnabled = await ff.isFeatureFlagSet(mint, exports.FLAG_PROBABILISTIC_MONEY);
        if (!pbsEnabled) {
            throw new Error('ProbabilisticModule: FLAG_PROBABILISTIC_MONEY (bit 20) is not set on this mint. ' +
                'Enable it via FeatureFlagsModule.setFeatureFlag({ mint, flag: FLAG_PROBABILISTIC_MONEY }) first.');
        }
        const [configPda] = derivePbsConfigPda(mint, this.programId);
        const [vaultPda] = derivePbsVaultPda(configPda, commitmentId, this.programId);
        const issuerTokenAccount = params.issuerTokenAccount ??
            (await this._getAssociatedTokenAddress(mint, this.provider.wallet.publicKey, tokenProgram));
        // CommitProbabilisticParams ABI:
        //   amount: u64 (8 bytes LE)
        //   condition_hash: [u8; 32]
        //   expiry_slot: u64 (8 bytes LE)
        //   commitment_id: u64 (8 bytes LE)
        //   claimant: Pubkey (32 bytes)
        // Total param bytes: 8 + 32 + 8 + 8 + 32 = 88
        // Total IX data: 8 (discriminator) + 88 = 96
        const data = Buffer.alloc(96);
        DISC_COMMIT_PROBABILISTIC.copy(data, 0);
        data.writeBigUInt64LE(BigInt(amount.toString()), 8);
        Buffer.from(conditionHash).copy(data, 16);
        data.writeBigUInt64LE(BigInt(expirySlot.toString()), 48);
        data.writeBigUInt64LE(BigInt(commitmentId.toString()), 56);
        claimant.toBuffer().copy(data, 64);
        const ix = new web3_js_1.TransactionInstruction({
            programId: this.programId,
            keys: [
                { pubkey: this.provider.wallet.publicKey, isSigner: true, isWritable: true }, // issuer
                { pubkey: configPda, isSigner: false, isWritable: false }, // config
                { pubkey: mint, isSigner: false, isWritable: false }, // stable_mint
                { pubkey: vaultPda, isSigner: false, isWritable: true }, // vault (init)
                { pubkey: escrowTokenAccount, isSigner: false, isWritable: true }, // escrow_token_account
                { pubkey: issuerTokenAccount, isSigner: false, isWritable: true }, // issuer_token_account
                { pubkey: tokenProgram, isSigner: false, isWritable: false }, // token_program
                { pubkey: web3_js_1.SystemProgram.programId, isSigner: false, isWritable: false }, // system_program
            ],
            data,
        });
        const tx = new web3_js_1.Transaction().add(ix);
        const txSig = await this.provider.sendAndConfirm(tx, []);
        return { commitmentId, txSig };
    }
    // ─── Write: proveAndResolve ─────────────────────────────────────────────
    /**
     * Release the full vault balance to the claimant upon proof submission.
     *
     * Only the claimant (matching `vault.claimant`) may call this. The
     * `proofHash` must equal `vault.condition_hash` or the transaction reverts
     * with `ProofHashMismatch`.
     *
     * @param commitmentId        - The commitment id from `commitProbabilistic`.
     * @param proofHash           - 32-byte proof matching the condition hash.
     * @param params              - Additional account params.
     * @returns Transaction signature.
     * @throws When `proofHash` is not 32 bytes.
     */
    async proveAndResolve(proofHash, params) {
        const { mint, commitmentId, escrowTokenAccount, claimantTokenAccount, tokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        if (proofHash.length !== 32)
            throw new Error('proofHash must be 32 bytes');
        const [configPda] = derivePbsConfigPda(mint, this.programId);
        const config = params.config ?? configPda;
        const [vaultPda] = derivePbsVaultPda(config, commitmentId, this.programId);
        // ProveAndResolve params ABI: proof_hash: [u8; 32]
        // Total: 8 (disc) + 32 = 40
        const data = Buffer.alloc(40);
        DISC_PROVE_AND_RESOLVE.copy(data, 0);
        Buffer.from(proofHash).copy(data, 8);
        const ix = new web3_js_1.TransactionInstruction({
            programId: this.programId,
            keys: [
                { pubkey: this.provider.wallet.publicKey, isSigner: true, isWritable: false }, // claimant
                { pubkey: vaultPda, isSigner: false, isWritable: true }, // vault
                { pubkey: mint, isSigner: false, isWritable: false }, // stable_mint
                { pubkey: escrowTokenAccount, isSigner: false, isWritable: true }, // escrow_token_account
                { pubkey: claimantTokenAccount, isSigner: false, isWritable: true }, // claimant_token_account
                { pubkey: tokenProgram, isSigner: false, isWritable: false }, // token_program
            ],
            data,
        });
        const tx = new web3_js_1.Transaction().add(ix);
        return this.provider.sendAndConfirm(tx, []);
    }
    // ─── Write: partialResolve ──────────────────────────────────────────────
    /**
     * Partially release funds to the claimant; return the remainder to the issuer.
     *
     * Useful when the claimant delivered partial work and the issuer agrees to a
     * proportional payment. The vault transitions to `PartiallyResolved`.
     *
     * @param proofHash - 32-byte proof matching `vault.condition_hash`.
     * @param params    - Amounts and accounts.
     * @returns Transaction signature.
     * @throws When `amount` is zero or exceeds vault balance.
     */
    async partialResolve(proofHash, params) {
        const { mint, commitmentId, amount, escrowTokenAccount, claimantTokenAccount, issuerTokenAccount, tokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        if (proofHash.length !== 32)
            throw new Error('proofHash must be 32 bytes');
        if (amount.lten(0))
            throw new Error('amount must be > 0');
        const [configPda] = derivePbsConfigPda(mint, this.programId);
        const config = params.config ?? configPda;
        const [vaultPda] = derivePbsVaultPda(config, commitmentId, this.programId);
        // PartialResolve params ABI:
        //   amount: u64 (8 bytes LE)
        //   proof_hash: [u8; 32]
        // Total: 8 (disc) + 8 + 32 = 48
        const data = Buffer.alloc(48);
        DISC_PARTIAL_RESOLVE.copy(data, 0);
        data.writeBigUInt64LE(BigInt(amount.toString()), 8);
        Buffer.from(proofHash).copy(data, 16);
        const ix = new web3_js_1.TransactionInstruction({
            programId: this.programId,
            keys: [
                { pubkey: this.provider.wallet.publicKey, isSigner: true, isWritable: false }, // claimant
                { pubkey: vaultPda, isSigner: false, isWritable: true }, // vault
                { pubkey: mint, isSigner: false, isWritable: false }, // stable_mint
                { pubkey: escrowTokenAccount, isSigner: false, isWritable: true }, // escrow_token_account
                { pubkey: claimantTokenAccount, isSigner: false, isWritable: true }, // claimant_token_account
                { pubkey: issuerTokenAccount, isSigner: false, isWritable: true }, // issuer_token_account
                { pubkey: tokenProgram, isSigner: false, isWritable: false }, // token_program
            ],
            data,
        });
        const tx = new web3_js_1.Transaction().add(ix);
        return this.provider.sendAndConfirm(tx, []);
    }
    // ─── Write: expireAndRefund ─────────────────────────────────────────────
    /**
     * Refund the issuer after the vault has passed its expiry slot.
     *
     * Permissionless — anyone may call this once `clock.slot >= vault.expiry_slot`.
     * If the escrow is already empty (e.g. all funds were partially resolved), the
     * vault is simply marked `Expired`.
     *
     * @param params - Accounts and expiry details.
     * @returns Transaction signature.
     */
    async expireAndRefund(params) {
        const { mint, commitmentId, escrowTokenAccount, issuerTokenAccount, tokenProgram = spl_token_1.TOKEN_2022_PROGRAM_ID, } = params;
        const [configPda] = derivePbsConfigPda(mint, this.programId);
        const config = params.config ?? configPda;
        const [vaultPda] = derivePbsVaultPda(config, commitmentId, this.programId);
        // ExpireAndRefund has no extra params; only discriminator in data.
        const data = Buffer.alloc(8);
        DISC_EXPIRE_AND_REFUND.copy(data, 0);
        const ix = new web3_js_1.TransactionInstruction({
            programId: this.programId,
            keys: [
                { pubkey: this.provider.wallet.publicKey, isSigner: true, isWritable: false }, // caller (permissionless)
                { pubkey: vaultPda, isSigner: false, isWritable: true }, // vault
                { pubkey: mint, isSigner: false, isWritable: false }, // stable_mint
                { pubkey: escrowTokenAccount, isSigner: false, isWritable: true }, // escrow_token_account
                { pubkey: issuerTokenAccount, isSigner: false, isWritable: true }, // issuer_token_account
                { pubkey: tokenProgram, isSigner: false, isWritable: false }, // token_program
            ],
            data,
        });
        const tx = new web3_js_1.Transaction().add(ix);
        return this.provider.sendAndConfirm(tx, []);
    }
    // ─── Read: getCommitment ────────────────────────────────────────────────
    /**
     * Fetch and decode a `ProbabilisticVault` account from on-chain.
     *
     * Returns the full decoded vault state, including remaining balance,
     * condition hash, status, and expiry slot.
     *
     * @param mint         - The stablecoin mint.
     * @param commitmentId - The commitment id.
     * @returns Decoded {@link ProbabilisticVault}.
     * @throws When the vault account is not found.
     */
    async getCommitment(mint, commitmentId) {
        const [configPda] = derivePbsConfigPda(mint, this.programId);
        const [vaultPda] = derivePbsVaultPda(configPda, commitmentId, this.programId);
        const accountInfo = await this.provider.connection.getAccountInfo(vaultPda);
        if (!accountInfo) {
            throw new Error(`ProbabilisticVault not found for commitmentId ${commitmentId.toString()} ` +
                `(PDA: ${vaultPda.toBase58()})`);
        }
        return ProbabilisticModule.decodeVault(accountInfo.data);
    }
    /**
     * Compute the remaining unlocked amount in a vault.
     * Off-chain replica of `ProbabilisticVault::remaining()`.
     *
     * @param vault - Decoded vault state.
     * @returns `committedAmount - resolvedAmount`.
     */
    remainingAmount(vault) {
        return vault.committedAmount > vault.resolvedAmount
            ? vault.committedAmount - vault.resolvedAmount
            : 0n;
    }
    /**
     * Returns `true` when the vault is in a terminal state (no further mutations).
     * Terminal = `Resolved` or `Expired`.
     */
    isTerminal(vault) {
        return vault.status === VaultStatus.Resolved || vault.status === VaultStatus.Expired;
    }
    // ─── PDA helpers (public) ───────────────────────────────────────────────
    /** Derive the `StablecoinConfig` PDA for a mint. */
    configPda(mint) {
        return derivePbsConfigPda(mint, this.programId);
    }
    /** Derive the `ProbabilisticVault` PDA for a config + commitment id. */
    vaultPda(config, commitmentId) {
        return derivePbsVaultPda(config, commitmentId, this.programId);
    }
    // ─── Static decode helper ───────────────────────────────────────────────
    /**
     * Decode raw account bytes into a {@link ProbabilisticVault}.
     *
     * ProbabilisticVault layout (after 8-byte Anchor discriminator):
     *   config:           Pubkey  [32]
     *   issuer:           Pubkey  [32]
     *   claimant:         Pubkey  [32]
     *   stable_mint:      Pubkey  [32]
     *   committed_amount: u64     [8]
     *   resolved_amount:  u64     [8]
     *   condition_hash:   [u8;32] [32]
     *   expiry_slot:      u64     [8]
     *   commitment_id:    u64     [8]
     *   status:           u8      [1]
     *   bump:             u8      [1]
     *   Total: 8 + 32*4 + 8*4 + 32 + 2 = 8 + 128 + 32 + 32 + 2 = 202
     */
    static decodeVault(data) {
        let offset = 8; // skip discriminator
        const config = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
        offset += 32;
        const issuer = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
        offset += 32;
        const claimant = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
        offset += 32;
        const stableMint = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
        offset += 32;
        const committedAmount = data.readBigUInt64LE(offset);
        offset += 8;
        const resolvedAmount = data.readBigUInt64LE(offset);
        offset += 8;
        const conditionHash = new Uint8Array(data.slice(offset, offset + 32));
        offset += 32;
        const expirySlot = data.readBigUInt64LE(offset);
        offset += 8;
        const commitmentId = data.readBigUInt64LE(offset);
        offset += 8;
        const status = data.readUInt8(offset);
        offset += 1;
        const bump = data.readUInt8(offset);
        return {
            config,
            issuer,
            claimant,
            stableMint,
            committedAmount,
            resolvedAmount,
            conditionHash,
            expirySlot,
            commitmentId,
            status,
            bump,
        };
    }
    // ─── Private helpers ────────────────────────────────────────────────────
    /**
     * Derive an associated token address for a wallet + mint, using the given
     * token program.  Avoids a full @solana/spl-token import by computing it
     * manually via findProgramAddressSync.
     */
    async _getAssociatedTokenAddress(mint, owner, tokenProgram) {
        const ATA_PROGRAM_ID = new web3_js_1.PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJe1bsX');
        const [ata] = web3_js_1.PublicKey.findProgramAddressSync([owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()], ATA_PROGRAM_ID);
        return ata;
    }
}
exports.ProbabilisticModule = ProbabilisticModule;
//# sourceMappingURL=ProbabilisticModule.js.map