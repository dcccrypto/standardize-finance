import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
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
export declare const FLAG_DAO_COMMITTEE: bigint;
/**
 * Supported proposal action variants (mirrors ProposalAction enum in Anchor).
 */
export type ProposalActionKind = {
    kind: 'Pause';
} | {
    kind: 'Unpause';
} | {
    kind: 'SetFeatureFlag';
    flag: bigint;
} | {
    kind: 'ClearFeatureFlag';
    flag: bigint;
} | {
    kind: 'UpdateMinter';
    newMinter: PublicKey;
} | {
    kind: 'RevokeMinter';
    minter: PublicKey;
};
/**
 * On-chain state of a proposal, as decoded from the `ProposalPda` account.
 */
export interface ProposalAccount {
    /** Config pubkey this proposal targets. */
    config: PublicKey;
    /** Sequential proposal id (0-indexed). */
    proposalId: number;
    /** Proposer pubkey. */
    proposer: PublicKey;
    /** The action this proposal will execute when quorum is reached. */
    action: ProposalActionKind;
    /** List of committee members who have voted yes. */
    votes: PublicKey[];
    /** Whether the proposal has already been executed. */
    executed: boolean;
    /** Whether the proposal has been cancelled. */
    cancelled: boolean;
}
/**
 * Parameters for `initDaoCommittee`.
 */
export interface InitDaoCommitteeParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** List of committee member pubkeys (1–10). */
    members: PublicKey[];
    /** Minimum yes-votes needed to execute a proposal (1 ≤ quorum ≤ members.length). */
    quorum: number;
}
/**
 * Parameters for `proposeAction`.
 */
export interface ProposeActionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** Sequential proposal id to assign (must match next expected id on-chain). */
    proposalId: number;
    /** The action to propose. */
    action: ProposalActionKind;
}
/**
 * Parameters for `voteAction`.
 */
export interface VoteActionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** The proposal id to vote on. */
    proposalId: number;
}
/**
 * Parameters for `executeAction`.
 */
export interface ExecuteActionParams {
    /** The stablecoin mint. */
    mint: PublicKey;
    /** The proposal id to execute. */
    proposalId: number;
}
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
export declare class DaoCommitteeModule {
    private readonly provider;
    private readonly programId;
    static readonly CONFIG_SEED: Buffer<ArrayBuffer>;
    static readonly COMMITTEE_SEED: Buffer<ArrayBuffer>;
    static readonly PROPOSAL_SEED: Buffer<ArrayBuffer>;
    /**
     * @param provider   Anchor provider (wallet must have appropriate authority).
     * @param programId  SSS token program ID.
     */
    constructor(provider: AnchorProvider, programId: PublicKey);
    /**
     * Derive the `StablecoinConfig` PDA for the given mint.
     */
    getConfigPda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `DaoCommitteeConfig` PDA for the given mint.
     *
     * Seeds: `[b"dao-committee", config_pubkey]`
     */
    getCommitteePda(mint: PublicKey): [PublicKey, number];
    /**
     * Derive the `ProposalPda` for a specific proposal id.
     *
     * Seeds: `[b"dao-proposal", config_pubkey, proposal_id.to_le_bytes()]`
     * Note: `proposal_id` is a u64 on-chain, so we use 8 bytes LE.
     */
    getProposalPda(mint: PublicKey, proposalId: number): [PublicKey, number];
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
    initDaoCommittee(params: InitDaoCommitteeParams): Promise<TransactionSignature>;
    /**
     * Create a new governance proposal.
     *
     * Calls `propose_action` on the SSS token program.  The wallet must be a
     * registered committee member.
     *
     * @param params  `{ mint, proposalId, action }`
     * @returns       Transaction signature.
     */
    proposeAction(params: ProposeActionParams): Promise<TransactionSignature>;
    /**
     * Cast a yes-vote on an existing proposal.
     *
     * Calls `vote_action` on the SSS token program.  The wallet must be a
     * committee member who has not already voted on this proposal.
     *
     * @param params  `{ mint, proposalId }`
     * @returns       Transaction signature.
     */
    voteAction(params: VoteActionParams): Promise<TransactionSignature>;
    /**
     * Execute a proposal once quorum has been reached.
     *
     * Calls `execute_action` on the SSS token program.  Anyone may call this
     * once quorum is satisfied.  Fails if already executed or quorum not met.
     *
     * @param params  `{ mint, proposalId }`
     * @returns       Transaction signature.
     */
    executeAction(params: ExecuteActionParams): Promise<TransactionSignature>;
    /**
     * Fetch and decode a `ProposalPda` account from on-chain.
     *
     * Returns `null` if the account does not exist yet.
     *
     * @param mint        The stablecoin mint.
     * @param proposalId  The proposal id (0-indexed).
     */
    fetchProposal(mint: PublicKey, proposalId: number): Promise<ProposalAccount | null>;
    /**
     * Encode a `ProposalActionKind` into the Anchor enum wire format.
     * @internal
     */
    private _encodeAction;
    /**
     * Decode an Anchor enum action variant back to `ProposalActionKind`.
     * @internal
     */
    private _decodeAction;
    /**
     * Lazy-load + cache the Anchor program instance.
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=DaoCommitteeModule.d.ts.map