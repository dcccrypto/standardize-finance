import { Connection, PublicKey } from '@solana/web3.js';
/** Breakdown of backing asset types for a stablecoin reserve, in basis points. */
export interface ReserveCompositionData {
    /** The stablecoin mint address. */
    ssssMint: PublicKey;
    /** Cash and cash equivalents (0–10000 basis points). */
    cashBps: number;
    /** US Treasury Bills (0–10000 basis points). */
    tBillsBps: number;
    /** Crypto assets (0–10000 basis points). */
    cryptoBps: number;
    /** Other assets (0–10000 basis points). */
    otherBps: number;
    /** Solana slot at which the composition was last updated. */
    lastUpdatedSlot: bigint;
    /** Authority pubkey that last submitted the update. */
    lastUpdatedBy: PublicKey;
}
/**
 * ReserveCompositionModule — SSS-124.
 *
 * Provides helpers for the `ReserveComposition` PDA:
 * - `fetchReserveComposition`: read the on-chain breakdown for a mint.
 * - `deriveReserveCompositionPda`: deterministically derive the PDA address.
 *
 * @example
 * ```typescript
 * const mod = new ReserveCompositionModule(connection, programId);
 * const comp = await mod.fetchReserveComposition(mintPublicKey);
 * console.log(`Cash: ${comp.cashBps / 100}%`);
 * ```
 */
export declare class ReserveCompositionModule {
    private readonly connection;
    private readonly programId;
    static readonly SEED: Buffer<ArrayBuffer>;
    constructor(connection: Connection, programId: PublicKey);
    /**
     * Derive the `ReserveComposition` PDA address for a given mint.
     */
    deriveReserveCompositionPda(mint: PublicKey): [PublicKey, number];
    /**
     * Fetch and decode the `ReserveComposition` PDA for `mint`.
     *
     * Returns `null` if the account does not exist (composition never set).
     * Throws on connection or decode errors.
     */
    fetchReserveComposition(mint: PublicKey): Promise<ReserveCompositionData | null>;
}
//# sourceMappingURL=ReserveCompositionModule.d.ts.map