/**
 * SolanaStablecoin — high-level wrapper around SSSClient.
 *
 * Provides a `SolanaStablecoin.create()` factory that returns a fully
 * configured client instance, plus convenience aliases for common operations.
 */
import { SSSClient } from "./client.js";
import type { MintEvent, BurnEvent, SupplyResponse } from "./api-types.js";
export interface SolanaStablecoinConfig {
    /** Base URL of the SSS backend, e.g. "http://localhost:8080" */
    baseUrl: string;
    /** API key (X-Api-Key) */
    apiKey: string;
}
export declare class SolanaStablecoin {
    private readonly client;
    private constructor();
    /**
     * Factory method — creates a connected SolanaStablecoin instance.
     *
     * ```ts
     * const sss = SolanaStablecoin.create({ baseUrl: "http://localhost:8080", apiKey: "sss_..." });
     * ```
     */
    static create(config: SolanaStablecoinConfig): SolanaStablecoin;
    /**
     * Record an **off-chain** mint event in the SSS backend database.
     *
     * @remarks
     * **This method does NOT perform any on-chain Solana transaction.**
     * It only POSTs an event record to the SSS backend API (`/api/mint`).
     * To actually mint tokens on-chain, you must submit a Solana transaction
     * via the SSS program separately (e.g. using `SolanaStablecoin.mintTo()`
     * from the Anchor client wrapper).
     *
     * @param params.txSignature - The Solana transaction signature confirming
     * the on-chain mint. Must be a valid base58-encoded 88-character signature.
     * **Required:** the backend will reject requests without a confirmed
     * on-chain transaction signature.
     *
     * @throws {SSSError} if `params.amount` is not a positive number.
     * @throws {SSSError} if `params.txSignature` is missing or blank.
     */
    mint(params: {
        tokenMint: string;
        amount: number;
        recipient: string;
        txSignature: string;
    }): Promise<MintEvent>;
    /**
     * Record an **off-chain** burn event in the SSS backend database.
     *
     * @remarks
     * **This method does NOT perform any on-chain Solana transaction.**
     * It only POSTs an event record to the SSS backend API (`/api/burn`).
     * To actually burn tokens on-chain, you must submit a Solana transaction
     * via the SSS program separately (e.g. using `SolanaStablecoin.burnFrom()`
     * from the Anchor client wrapper).
     *
     * @param params.txSignature - The Solana transaction signature confirming
     * the on-chain burn. Must be a valid base58-encoded 88-character signature.
     * **Required:** the backend will reject requests without a confirmed
     * on-chain transaction signature.
     *
     * @throws {SSSError} if `params.amount` is not a positive number.
     * @throws {SSSError} if `params.txSignature` is missing or blank.
     */
    burn(params: {
        tokenMint: string;
        amount: number;
        source: string;
        txSignature: string;
    }): Promise<BurnEvent>;
    /** Get circulating supply for a token mint. */
    getSupply(tokenMint?: string): Promise<SupplyResponse>;
    /** Expose the underlying SSSClient for advanced usage. */
    get raw(): SSSClient;
}
//# sourceMappingURL=stablecoin.d.ts.map