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
exports.DaoCommitteeModule = exports.FLAG_DAO_COMMITTEE = void 0;
const web3_js_1 = require("@solana/web3.js");
const anchor_1 = require("@coral-xyz/anchor");
const spl_token_1 = require("@solana/spl-token");
// ─── Constants ────────────────────────────────────────────────────────────────
/**
 * Bit flag for the DAO Committee governance feature (SSS-068).
 *
 * When this flag is set in `StablecoinConfig.feature_flags`, DAO committee
 * governance is active. Proposals can be raised, voted on, and executed.
 *
 * Matches `FLAG_DAO_COMMITTEE` in the Anchor program (bit 2 = 0x04).
 *
 * @example
 * ```ts
 * const active = featureFlags.isFeatureFlagSet(mint, FLAG_DAO_COMMITTEE);
 * ```
 */
exports.FLAG_DAO_COMMITTEE = 1n << 2n; // 0x04
// ─── DaoCommitteeModule ───────────────────────────────────────────────────────
/**
 * DaoCommitteeModule — SDK client for the SSS DAO Committee governance
 * system (SSS-068).
 *
 * Wraps `init_dao_committee`, `propose_action`, `vote_action`, and
 * `execute_action` Anchor instructions.  Also provides a `fetchProposal`
 * helper to read on-chain proposal state.
 *
 * ## Workflow
 * 1. Admin calls `initDaoCommittee` to create the committee config PDA.
 * 2. Any committee member calls `proposeAction` to create a proposal.
 * 3. Each committee member calls `voteAction` to cast a yes-vote.
 * 4. Once quorum is reached, anyone may call `executeAction` to run the
 *    proposed governance action.
 *
 * @example
 * ```ts
 * import { DaoCommitteeModule, FLAG_DAO_COMMITTEE } from '@sss/sdk';
 *
 * const dao = new DaoCommitteeModule(provider, programId);
 *
 * // 1. Initialise committee (admin only)
 * await dao.initDaoCommittee({ mint, members: [alice, bob, carol], quorum: 2 });
 *
 * // 2. Propose pausing the stablecoin
 * await dao.proposeAction({ mint, proposalId: 0, action: { kind: 'Pause' } });
 *
 * // 3. Members vote
 * await dao.voteAction({ mint, proposalId: 0 });   // alice
 * await dao.voteAction({ mint, proposalId: 0 });   // bob  (quorum reached)
 *
 * // 4. Execute
 * await dao.executeAction({ mint, proposalId: 0 });
 *
 * // 5. Inspect on-chain state
 * const proposal = await dao.fetchProposal(mint, 0);
 * console.log(proposal?.executed); // true
 * ```
 */
class DaoCommitteeModule {
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider, programId) {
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
        return web3_js_1.PublicKey.findProgramAddressSync([DaoCommitteeModule.CONFIG_SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Derive the `DaoCommitteeConfig` PDA for the given mint.
     *
     * Seeds: `[b"dao-committee", config_pubkey]`
     */
    getCommitteePda(mint) {
        const [config] = this.getConfigPda(mint);
        return web3_js_1.PublicKey.findProgramAddressSync([DaoCommitteeModule.COMMITTEE_SEED, config.toBuffer()], this.programId);
    }
    /**
     * Derive the `ProposalPda` for a specific proposal id.
     *
     * Seeds: `[b"dao-proposal", config_pubkey, proposal_id.to_le_bytes()]`
     * Note: `proposal_id` is a u64 on-chain, so we use 8 bytes LE.
     */
    getProposalPda(mint, proposalId) {
        const [config] = this.getConfigPda(mint);
        const idBuf = Buffer.alloc(8);
        idBuf.writeBigUInt64LE(BigInt(proposalId), 0);
        return web3_js_1.PublicKey.findProgramAddressSync([DaoCommitteeModule.PROPOSAL_SEED, config.toBuffer(), idBuf], this.programId);
    }
    // ─── Writes ──────────────────────────────────────────────────────────────
    /**
     * Initialise the DAO Committee PDA for this mint.
     *
     * Calls `init_dao_committee` on the SSS token program.
     * The wallet in `provider` must be the admin authority of the
     * `StablecoinConfig`.  Requires `FLAG_DAO_COMMITTEE` to be set first.
     *
     * @param params  `{ mint, members, quorum }`
     * @returns       Transaction signature.
     */
    async initDaoCommittee(params) {
        const { mint, members, quorum } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [committee] = this.getCommitteePda(mint);
        return program.methods
            .initDaoCommittee(members, quorum)
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint,
            config,
            committee,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Create a new governance proposal.
     *
     * Calls `propose_action` on the SSS token program.  The wallet must be a
     * registered committee member.
     *
     * @param params  `{ mint, proposalId, action }`
     * @returns       Transaction signature.
     */
    async proposeAction(params) {
        const { mint, proposalId, action } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [committee] = this.getCommitteePda(mint);
        const [proposal] = this.getProposalPda(mint, proposalId);
        // IDL expects: (action, param, target) — proposalId is NOT an arg (comes from committee.next_proposal_id)
        return program.methods
            .proposeAction(this._encodeAction(action), new anchor_1.BN(0), web3_js_1.PublicKey.default)
            .accounts({
            proposer: this.provider.wallet.publicKey,
            mint,
            config,
            committee,
            proposal,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
            systemProgram: web3_js_1.PublicKey.default,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Cast a yes-vote on an existing proposal.
     *
     * Calls `vote_action` on the SSS token program.  The wallet must be a
     * committee member who has not already voted on this proposal.
     *
     * @param params  `{ mint, proposalId }`
     * @returns       Transaction signature.
     */
    async voteAction(params) {
        const { mint, proposalId } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [committee] = this.getCommitteePda(mint);
        const [proposal] = this.getProposalPda(mint, proposalId);
        return program.methods
            .voteAction(proposalId)
            .accounts({
            voter: this.provider.wallet.publicKey,
            mint,
            config,
            committee,
            proposal,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Execute a proposal once quorum has been reached.
     *
     * Calls `execute_action` on the SSS token program.  Anyone may call this
     * once quorum is satisfied.  Fails if already executed or quorum not met.
     *
     * @param params  `{ mint, proposalId }`
     * @returns       Transaction signature.
     */
    async executeAction(params) {
        const { mint, proposalId } = params;
        const program = await this._loadProgram();
        const [config] = this.getConfigPda(mint);
        const [committee] = this.getCommitteePda(mint);
        const [proposal] = this.getProposalPda(mint, proposalId);
        return program.methods
            .executeAction(proposalId)
            .accounts({
            executor: this.provider.wallet.publicKey,
            mint,
            config,
            committee,
            proposal,
            tokenProgram: spl_token_1.TOKEN_2022_PROGRAM_ID,
        })
            .rpc({ commitment: 'confirmed' });
    }
    // ─── Reads ───────────────────────────────────────────────────────────────
    /**
     * Fetch and decode a `ProposalPda` account from on-chain.
     *
     * Returns `null` if the account does not exist yet.
     *
     * @param mint        The stablecoin mint.
     * @param proposalId  The proposal id (0-indexed).
     */
    async fetchProposal(mint, proposalId) {
        const program = await this._loadProgram();
        const [pda] = this.getProposalPda(mint, proposalId);
        try {
            const raw = await program.account.proposalPda.fetch(pda);
            return {
                config: raw.config,
                proposalId: raw.proposalId,
                proposer: raw.proposer,
                action: this._decodeAction(raw.action),
                votes: (raw.votes ?? []),
                executed: raw.executed,
                cancelled: raw.cancelled,
            };
        }
        catch {
            return null;
        }
    }
    // ─── Internals ───────────────────────────────────────────────────────────
    /**
     * Encode a `ProposalActionKind` into the Anchor enum wire format.
     * @internal
     */
    _encodeAction(action) {
        switch (action.kind) {
            case 'Pause':
                return { pause: {} };
            case 'Unpause':
                return { unpause: {} };
            case 'SetFeatureFlag':
                return { setFeatureFlag: { flag: new anchor_1.BN(action.flag.toString()) } };
            case 'ClearFeatureFlag':
                return { clearFeatureFlag: { flag: new anchor_1.BN(action.flag.toString()) } };
            case 'UpdateMinter':
                return { updateMinter: { newMinter: action.newMinter } };
            case 'RevokeMinter':
                return { revokeMinter: { minter: action.minter } };
        }
    }
    /**
     * Decode an Anchor enum action variant back to `ProposalActionKind`.
     * @internal
     */
    _decodeAction(raw) {
        if (raw.pause !== undefined)
            return { kind: 'Pause' };
        if (raw.unpause !== undefined)
            return { kind: 'Unpause' };
        if (raw.setFeatureFlag !== undefined)
            return { kind: 'SetFeatureFlag', flag: BigInt(raw.setFeatureFlag.flag.toString()) };
        if (raw.clearFeatureFlag !== undefined)
            return { kind: 'ClearFeatureFlag', flag: BigInt(raw.clearFeatureFlag.flag.toString()) };
        if (raw.updateMinter !== undefined)
            return { kind: 'UpdateMinter', newMinter: raw.updateMinter.newMinter };
        if (raw.revokeMinter !== undefined)
            return { kind: 'RevokeMinter', minter: raw.revokeMinter.minter };
        throw new Error(`Unknown ProposalAction variant: ${JSON.stringify(raw)}`);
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
exports.DaoCommitteeModule = DaoCommitteeModule;
DaoCommitteeModule.CONFIG_SEED = Buffer.from('stablecoin-config');
DaoCommitteeModule.COMMITTEE_SEED = Buffer.from('dao-committee');
DaoCommitteeModule.PROPOSAL_SEED = Buffer.from('dao-proposal');
//# sourceMappingURL=DaoCommitteeModule.js.map