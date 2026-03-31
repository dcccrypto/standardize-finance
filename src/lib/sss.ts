/**
 * SSS SDK integration layer for the frontend.
 * Wraps @stbr/sss-token SDK with wallet adapter compatibility.
 */

import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@coral-xyz/anchor";
import {
  SSS_TOKEN_PROGRAM_ID,
  FeatureFlagsModule,
} from "@stbr/sss-token";

export const DEVNET_CONNECTION = new Connection(
  clusterApiUrl("devnet"),
  "confirmed"
);

/**
 * Create an SDK instance from a wallet adapter wallet.
 * wallet must be connected and have signTransaction/signAllTransactions.
 */
// Use SolanaStablecoin.create() for initialization — constructor is private
// All module factories exposed here for use in hooks

export function makeProvider(wallet: Wallet) {
  return new AnchorProvider(DEVNET_CONNECTION, wallet, { commitment: "confirmed" });
}

export function createFeatureFlagsModule(wallet: Wallet) {
  return new FeatureFlagsModule(makeProvider(wallet) as any, SSS_TOKEN_PROGRAM_ID);
}

/**
 * Fetch stablecoin config from chain.
 * Returns null if not found.
 */
export async function fetchStablecoinConfig(mintAddress: string) {
  try {
    const mint = new PublicKey(mintAddress);
    const [configPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("stablecoin-config"), mint.toBuffer()],
      SSS_TOKEN_PROGRAM_ID
    );
    const accountInfo = await DEVNET_CONNECTION.getAccountInfo(configPda);
    if (!accountInfo) return null;
    return { address: configPda.toBase58(), data: accountInfo.data };
  } catch {
    return null;
  }
}

export { SSS_TOKEN_PROGRAM_ID };
