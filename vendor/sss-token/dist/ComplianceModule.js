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
exports.ComplianceModule = void 0;
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
/**
 * ComplianceModule — SSS-2 blacklist + freeze/thaw operations.
 * Wraps the transfer-hook blacklist and Token-2022 freeze authority.
 */
class ComplianceModule {
    constructor(provider, mint, hookProgramId) {
        /**
         * Load the Anchor program instance for the transfer-hook (lazy, cached).
         * @internal
         */
        this._program = null;
        this.provider = provider;
        this.mint = mint;
        this.hookProgramId = hookProgramId;
    }
    /**
     * Derive the blacklist state PDA for this mint.
     */
    getBlacklistPda() {
        return web3_js_1.PublicKey.findProgramAddressSync([ComplianceModule.BLACKLIST_SEED, this.mint.toBuffer()], this.hookProgramId);
    }
    /**
     * Initialize the blacklist state PDA for this mint.
     * Must be called once after deploying an SSS-2 stablecoin before
     * `addToBlacklist` / `removeFromBlacklist` can be used.
     * Caller must be the compliance authority.
     */
    async initializeBlacklist() {
        const program = await this._loadProgram();
        const [blacklistState] = this.getBlacklistPda();
        return program.methods
            .initializeExtraAccountMetaList()
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint: this.mint,
            blacklistState,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Add an address to the on-chain blacklist.
     * Calls `blacklist_add` on the transfer-hook program via Anchor.
     * Caller must be the compliance authority recorded in `BlacklistState`.
     */
    async addToBlacklist(address) {
        const program = await this._loadProgram();
        const [blacklistState] = this.getBlacklistPda();
        return program.methods
            .blacklistAdd(address)
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint: this.mint,
            blacklistState,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Remove an address from the on-chain blacklist.
     * Calls `blacklist_remove` on the transfer-hook program via Anchor.
     * Caller must be the compliance authority recorded in `BlacklistState`.
     */
    async removeFromBlacklist(address) {
        const program = await this._loadProgram();
        const [blacklistState] = this.getBlacklistPda();
        return program.methods
            .blacklistRemove(address)
            .accounts({
            authority: this.provider.wallet.publicKey,
            mint: this.mint,
            blacklistState,
        })
            .rpc({ commitment: 'confirmed' });
    }
    /**
     * Freeze a token account — prevents any transfers.
     * Uses the Token-2022 freeze authority (held by the compliance authority).
     */
    async freezeAccount(targetTokenAccount) {
        return (0, spl_token_1.freezeAccount)(this.provider.connection, this.provider.wallet, targetTokenAccount, this.mint, this.provider.wallet.publicKey, [], { commitment: 'confirmed' }, spl_token_1.TOKEN_2022_PROGRAM_ID);
    }
    /**
     * Thaw a frozen token account.
     */
    async thawAccount(targetTokenAccount) {
        return (0, spl_token_1.thawAccount)(this.provider.connection, this.provider.wallet, targetTokenAccount, this.mint, this.provider.wallet.publicKey, [], { commitment: 'confirmed' }, spl_token_1.TOKEN_2022_PROGRAM_ID);
    }
    /**
     * Fetch the full on-chain blacklist as an array of PublicKeys.
     * Reads the `BlacklistState` account via the Anchor IDL account fetch.
     * Returns an empty array if the blacklist has not been initialized yet.
     */
    async getBlacklist() {
        const program = await this._loadProgram();
        const [pda] = this.getBlacklistPda();
        try {
            const state = await program.account.blacklistState.fetch(pda);
            return state.blacklisted;
        }
        catch {
            // Account doesn't exist yet (not initialized) — return empty list
            return [];
        }
    }
    /**
     * Check if an address is on the on-chain blacklist.
     * Reads the blacklist PDA account data from the transfer hook program.
     */
    async isBlacklisted(address) {
        const [pda] = this.getBlacklistPda();
        const accountInfo = await this.provider.connection.getAccountInfo(pda);
        if (!accountInfo)
            return false;
        // Parse the blacklist account data
        // Layout: discriminator(8) + mint(32) + authority(32) + vec_len(4) + entries(32 each)
        const data = accountInfo.data;
        const DISC_SIZE = 8;
        const PUBKEY_SIZE = 32;
        const VEC_LEN_OFFSET = DISC_SIZE + PUBKEY_SIZE + PUBKEY_SIZE; // 72
        if (data.length < VEC_LEN_OFFSET + 4)
            return false;
        const vecLen = data.readUInt32LE(VEC_LEN_OFFSET);
        const entriesOffset = VEC_LEN_OFFSET + 4;
        for (let i = 0; i < vecLen; i++) {
            const start = entriesOffset + i * PUBKEY_SIZE;
            if (start + PUBKEY_SIZE > data.length)
                break;
            const pk = new web3_js_1.PublicKey(data.slice(start, start + PUBKEY_SIZE));
            if (pk.equals(address))
                return true;
        }
        return false;
    }
    async _loadProgram() {
        if (this._program)
            return this._program;
        const { Program: AnchorProgram } = await Promise.resolve().then(() => __importStar(require('@coral-xyz/anchor')));
        const idl = await Promise.resolve().then(() => __importStar(require('./idl/sss_transfer_hook.json')));
        this._program = new AnchorProgram(idl, this.provider);
        return this._program;
    }
}
exports.ComplianceModule = ComplianceModule;
ComplianceModule.BLACKLIST_SEED = Buffer.from('blacklist-state');
//# sourceMappingURL=ComplianceModule.js.map