/**
 * SSS-056 — Direction 3: CPI Composability SDK Module
 *
 * TypeScript wrapper for the on-chain CPI Composability Standard (SSS-055).
 *
 * External programs that want to mint/burn SSS tokens via CPI should use
 * the standardized `cpi_mint` / `cpi_burn` entrypoints instead of the raw
 * `mint` / `burn` instructions. These entrypoints gate on an `InterfaceVersion`
 * PDA — callers pin to a known version and receive an explicit error if the
 * interface is deprecated or mismatched.
 *
 * This module provides:
 *  - `CpiModule` — wraps `cpi_mint`, `cpi_burn`, `init_interface_version`,
 *    `update_interface_version` instructions via Anchor.
 *  - `getInterfaceVersionPda` — derive the PDA off-chain.
 *  - `fetchInterfaceVersion` — read current version + active flag.
 *  - `isSssProgramCompatible` — convenience check for callers before CPI.
 *
 * @example
 * ```ts
 * const cpi = new CpiModule(provider, mint);
 *
 * // One-time setup (authority only)
 * await cpi.initInterfaceVersion();
 *
 * // External program issuing a CPI mint
 * await cpi.cpiMint({ amount: 1_000_000n, recipient: userTokenAccount });
 *
 * // Check compatibility before constructing a CPI call
 * const ok = await cpi.isSssProgramCompatible(connection);
 * ```
 */
import { Connection, PublicKey, TransactionSignature } from '@solana/web3.js';
import { AnchorProvider } from '@coral-xyz/anchor';
/**
 * The current CPI interface version for the SSS program (SSS-055).
 * Pass this as `requiredVersion` to `cpiMint` / `cpiBurn` unless you
 * intentionally want to test version-mismatch error paths.
 */
export declare const CURRENT_INTERFACE_VERSION = 1;
/**
 * On-chain `InterfaceVersion` account data, decoded from the PDA.
 */
export interface InterfaceVersionInfo {
    /** The SSS mint this interface applies to */
    mint: PublicKey;
    /**
     * Current interface version.
     * Callers should pin to `CURRENT_INTERFACE_VERSION` and reject if mismatched.
     */
    version: number;
    /**
     * Whether this interface is active.
     * `false` means the protocol has been deprecated; stop using this program.
     */
    active: boolean;
    /**
     * Interface namespace bytes (up to 32 bytes, zero-padded).
     * Discriminators follow `sha256("global:<instruction_name>")[..8]`.
     */
    namespace: Uint8Array;
    /** PDA bump seed */
    bump: number;
}
/** Parameters for `cpiMint` */
export interface CpiMintParams {
    /** Amount to mint in base units (e.g. 1_000_000n = 1.0 with 6 decimals) */
    amount: bigint;
    /** Recipient's SSS token account (Token-2022) */
    recipient: PublicKey;
    /**
     * Interface version to pin against. Defaults to `CURRENT_INTERFACE_VERSION`.
     * The on-chain program rejects if this doesn't match the PDA version.
     */
    requiredVersion?: number;
    /**
     * Token program for the SSS mint (defaults to TOKEN_2022_PROGRAM_ID).
     * Override only if using a non-standard token program in tests.
     */
    tokenProgram?: PublicKey;
}
/** Parameters for `cpiBurn` */
export interface CpiBurnParams {
    /** Amount to burn in base units */
    amount: bigint;
    /** Minter's SSS token account to burn from (must be owned by the provider wallet) */
    source: PublicKey;
    /**
     * Interface version to pin against. Defaults to `CURRENT_INTERFACE_VERSION`.
     */
    requiredVersion?: number;
    /** Token program for the SSS mint (defaults to TOKEN_2022_PROGRAM_ID) */
    tokenProgram?: PublicKey;
}
/** Parameters for `updateInterfaceVersion` */
export interface UpdateInterfaceVersionParams {
    /** Bump to a new version number (omit to leave unchanged) */
    newVersion?: number;
    /** Set the active flag (omit to leave unchanged) */
    active?: boolean;
}
/**
 * Derive the `InterfaceVersion` PDA for a given SSS mint.
 *
 * Seeds: `["interface-version", mint]`
 *
 * @param mint      - The SSS stablecoin mint
 * @param programId - The SSS token program (defaults to mainnet/devnet address)
 * @returns `[pda, bump]`
 */
export declare function getInterfaceVersionPda(mint: PublicKey, programId?: PublicKey): [PublicKey, number];
/**
 * SDK module for the Direction 3 CPI Composability Standard (SSS-056).
 *
 * Wraps the four on-chain CPI instructions:
 *  - `init_interface_version`   — one-time authority setup
 *  - `update_interface_version` — bump version or deprecate
 *  - `cpi_mint`                 — standardized mint entrypoint
 *  - `cpi_burn`                 — standardized burn entrypoint
 *
 * Also exposes `fetchInterfaceVersion` and `isSssProgramCompatible` for
 * off-chain compatibility checking before constructing CPI calls.
 */
export declare class CpiModule {
    private readonly provider;
    private readonly mint;
    private readonly programId;
    private _program;
    constructor(provider: AnchorProvider, mint: PublicKey, programId?: PublicKey);
    private _loadProgram;
    /**
     * Derive the `InterfaceVersion` PDA for this module's mint.
     */
    getInterfaceVersionPda(): [PublicKey, number];
    /**
     * Derive the `StablecoinConfig` PDA for this module's mint.
     */
    getConfigPda(): PublicKey;
    /**
     * Derive the `MinterInfo` PDA for the current provider wallet (or a given minter).
     */
    getMinterInfoPda(minter?: PublicKey): PublicKey;
    /**
     * Fetch and decode the on-chain `InterfaceVersion` PDA.
     *
     * Returns `null` if the PDA has not been initialized yet (stablecoin
     * authority has not called `initInterfaceVersion`).
     *
     * @param connection - Solana connection
     */
    fetchInterfaceVersion(connection: Connection): Promise<InterfaceVersionInfo | null>;
    /**
     * Convenience helper: check if the on-chain SSS program is compatible with
     * the calling client before building a CPI.
     *
     * Returns `true` if:
     *  1. The `InterfaceVersion` PDA exists
     *  2. `active` is `true` (interface not deprecated)
     *  3. `version` matches `expectedVersion` (defaults to `CURRENT_INTERFACE_VERSION`)
     *
     * @param connection      - Solana connection
     * @param expectedVersion - Version the caller was built against (default: 1)
     */
    isSssProgramCompatible(connection: Connection, expectedVersion?: number): Promise<boolean>;
    /**
     * One-time initialization of the `InterfaceVersion` PDA for this mint.
     *
     * **Authority only.** Must be called by the stablecoin authority before
     * external programs can use `cpiMint` or `cpiBurn`.
     *
     * Sets `version = 1`, `active = true`, and records the interface namespace.
     */
    initInterfaceVersion(): Promise<TransactionSignature>;
    /**
     * Update the on-chain `InterfaceVersion` PDA.
     *
     * **Authority only.** Use to:
     *  - Bump the version after a breaking interface change (`newVersion`)
     *  - Deprecate the interface (`active: false`) when migrating to a new program
     *
     * @param params - Fields to update; omit a field to leave it unchanged
     */
    updateInterfaceVersion(params: UpdateInterfaceVersionParams): Promise<TransactionSignature>;
    /**
     * Call the standardized `cpi_mint` entrypoint.
     *
     * Validates the `InterfaceVersion` PDA on-chain before minting.
     * The caller (provider wallet) must be a registered minter with sufficient cap.
     *
     * @param params - Mint parameters including `amount`, `recipient`, and optional `requiredVersion`
     *
     * @throws If the interface is deprecated, version mismatched, or the minter is unauthorized.
     *
     * @example
     * ```ts
     * const sig = await cpi.cpiMint({
     *   amount: 1_000_000n,
     *   recipient: userTokenAccount,
     * });
     * ```
     */
    cpiMint(params: CpiMintParams): Promise<TransactionSignature>;
    /**
     * Call the standardized `cpi_burn` entrypoint.
     *
     * Validates the `InterfaceVersion` PDA on-chain before burning.
     * The caller (provider wallet) must be a registered minter.
     * The `source` token account must be owned by the minter.
     *
     * @param params - Burn parameters including `amount`, `source`, and optional `requiredVersion`
     *
     * @throws If the interface is deprecated, version mismatched, or the minter is unauthorized.
     *
     * @example
     * ```ts
     * const sig = await cpi.cpiBurn({
     *   amount: 500_000n,
     *   source: minterTokenAccount,
     * });
     * ```
     */
    cpiBurn(params: CpiBurnParams): Promise<TransactionSignature>;
}
//# sourceMappingURL=CpiModule.d.ts.map