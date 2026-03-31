import { PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * ComplianceModule — SSS-2 blacklist + freeze/thaw operations.
 * Wraps the transfer-hook blacklist and Token-2022 freeze authority.
 */
export declare class ComplianceModule {
    private readonly provider;
    private readonly mint;
    private readonly hookProgramId;
    static readonly BLACKLIST_SEED: Buffer<ArrayBuffer>;
    constructor(provider: AnchorProvider, mint: PublicKey, hookProgramId: PublicKey);
    /**
     * Derive the blacklist state PDA for this mint.
     */
    getBlacklistPda(): [PublicKey, number];
    /**
     * Initialize the blacklist state PDA for this mint.
     * Must be called once after deploying an SSS-2 stablecoin before
     * `addToBlacklist` / `removeFromBlacklist` can be used.
     * Caller must be the compliance authority.
     */
    initializeBlacklist(): Promise<TransactionSignature>;
    /**
     * Add an address to the on-chain blacklist.
     * Calls `blacklist_add` on the transfer-hook program via Anchor.
     * Caller must be the compliance authority recorded in `BlacklistState`.
     */
    addToBlacklist(address: PublicKey): Promise<TransactionSignature>;
    /**
     * Remove an address from the on-chain blacklist.
     * Calls `blacklist_remove` on the transfer-hook program via Anchor.
     * Caller must be the compliance authority recorded in `BlacklistState`.
     */
    removeFromBlacklist(address: PublicKey): Promise<TransactionSignature>;
    /**
     * Freeze a token account — prevents any transfers.
     * Uses the Token-2022 freeze authority (held by the compliance authority).
     */
    freezeAccount(targetTokenAccount: PublicKey): Promise<TransactionSignature>;
    /**
     * Thaw a frozen token account.
     */
    thawAccount(targetTokenAccount: PublicKey): Promise<TransactionSignature>;
    /**
     * Fetch the full on-chain blacklist as an array of PublicKeys.
     * Reads the `BlacklistState` account via the Anchor IDL account fetch.
     * Returns an empty array if the blacklist has not been initialized yet.
     */
    getBlacklist(): Promise<PublicKey[]>;
    /**
     * Check if an address is on the on-chain blacklist.
     * Reads the blacklist PDA account data from the transfer hook program.
     */
    isBlacklisted(address: PublicKey): Promise<boolean>;
    /**
     * Load the Anchor program instance for the transfer-hook (lazy, cached).
     * @internal
     */
    private _program;
    private _loadProgram;
}
//# sourceMappingURL=ComplianceModule.d.ts.map