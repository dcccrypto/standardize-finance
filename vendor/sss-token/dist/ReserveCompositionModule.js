"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReserveCompositionModule = void 0;
const web3_js_1 = require("@solana/web3.js");
// ─── ReserveCompositionModule ─────────────────────────────────────────────────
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
class ReserveCompositionModule {
    constructor(connection, programId) {
        this.connection = connection;
        this.programId = programId;
    }
    /**
     * Derive the `ReserveComposition` PDA address for a given mint.
     */
    deriveReserveCompositionPda(mint) {
        return web3_js_1.PublicKey.findProgramAddressSync([ReserveCompositionModule.SEED, mint.toBuffer()], this.programId);
    }
    /**
     * Fetch and decode the `ReserveComposition` PDA for `mint`.
     *
     * Returns `null` if the account does not exist (composition never set).
     * Throws on connection or decode errors.
     */
    async fetchReserveComposition(mint) {
        const [pda] = this.deriveReserveCompositionPda(mint);
        const accountInfo = await this.connection.getAccountInfo(pda);
        if (!accountInfo)
            return null;
        // Decode raw account data (skip 8-byte discriminator)
        const data = accountInfo.data;
        let offset = 8;
        const readPubkey = () => {
            const pk = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            return pk;
        };
        const readU16 = () => {
            const v = data.readUInt16LE(offset);
            offset += 2;
            return v;
        };
        const readU64 = () => {
            const v = data.readBigUInt64LE(offset);
            offset += 8;
            return v;
        };
        const ssssMint = readPubkey();
        const cashBps = readU16();
        const tBillsBps = readU16();
        const cryptoBps = readU16();
        const otherBps = readU16();
        const lastUpdatedSlot = readU64();
        const lastUpdatedBy = readPubkey();
        return {
            ssssMint,
            cashBps,
            tBillsBps,
            cryptoBps,
            otherBps,
            lastUpdatedSlot,
            lastUpdatedBy,
        };
    }
}
exports.ReserveCompositionModule = ReserveCompositionModule;
ReserveCompositionModule.SEED = Buffer.from('reserve-composition');
//# sourceMappingURL=ReserveCompositionModule.js.map