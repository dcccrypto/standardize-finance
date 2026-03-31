"use client";

import { useCallback, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@coral-xyz/anchor";
import {
  SolanaStablecoin,
  SSS_TOKEN_PROGRAM_ID,
  SSS_TRANSFER_HOOK_PROGRAM_ID,
  ComplianceModule,
  FeatureFlagsModule,
} from "@stbr/sss-token";
import { PublicKey } from "@solana/web3.js";

export function useAnchorProvider() {
  const { connection } = useConnection();
  const wallet = useWallet();

  if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) {
    return null;
  }

  const anchorWallet = {
    publicKey: wallet.publicKey,
    signTransaction: wallet.signTransaction,
    signAllTransactions: wallet.signAllTransactions,
    payer: { publicKey: wallet.publicKey } as any,
  } as any;

  return new AnchorProvider(connection, anchorWallet, { commitment: "confirmed" });
}

export function useSSS() {
  const provider = useAnchorProvider();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ComplianceModule needs (provider, mint, hookProgramId) — mint is passed per-stablecoin at call time
  // so we expose a factory instead
  const getCompliance = (mint: PublicKey) => provider
    ? new ComplianceModule(provider as any, mint, SSS_TRANSFER_HOOK_PROGRAM_ID)
    : null;
  const featureFlags = provider ? new FeatureFlagsModule(provider as any, SSS_TOKEN_PROGRAM_ID) : null;

  const run = useCallback(async <T>(fn: () => Promise<T>): Promise<T | null> => {
    setLoading(true);
    setError(null);
    try {
      const result = await fn();
      return result;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Deploy a new stablecoin using SolanaStablecoin.create()
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deploy = useCallback(async (config: any) => {
    if (!provider) throw new Error("Wallet not connected");
    return SolanaStablecoin.create(provider as any, config, { programId: SSS_TOKEN_PROGRAM_ID });
  }, [provider]);

  return { getCompliance, featureFlags, loading, error, run, deploy, connected: !!provider, provider };
}
