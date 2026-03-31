"use client";

import { useState, useCallback } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@coral-xyz/anchor";

export function useSSS() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connected = !!(wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions);

  const getProvider = useCallback(() => {
    if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) {
      throw new Error("Wallet not connected");
    }
    const anchorWallet = {
      publicKey: wallet.publicKey,
      signTransaction: wallet.signTransaction.bind(wallet),
      signAllTransactions: wallet.signAllTransactions.bind(wallet),
      payer: { publicKey: wallet.publicKey } as any,
    } as any;
    return new AnchorProvider(connection, anchorWallet, { commitment: "confirmed" });
  }, [wallet.publicKey, wallet.signTransaction, wallet.signAllTransactions, connection]);

  const deploy = useCallback(async (config: {
    name: string;
    symbol: string;
    decimals: number;
    maxSupply: bigint;
    preset: "SSS-1" | "SSS-2" | "SSS-3";
  }) => {
    setLoading(true);
    setError(null);
    try {
      const { SolanaStablecoin, SSS_TOKEN_PROGRAM_ID } = await import("@stbr/sss-token");
      const provider = getProvider();
      return await SolanaStablecoin.create(provider as any, config as any, { programId: SSS_TOKEN_PROGRAM_ID });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, [getProvider]);

  return { deploy, loading, error, connected };
}
