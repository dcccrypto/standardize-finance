"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@coral-xyz/anchor";

// Pre-load SDK at module level so it's ready before any user interaction
let sdkPromise: Promise<typeof import("@stbr/sss-token")> | null = null;
function preloadSdk() {
  if (!sdkPromise) {
    sdkPromise = import("@stbr/sss-token");
  }
  return sdkPromise;
}

export function useSSS() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sdkRef = useRef<typeof import("@stbr/sss-token") | null>(null);

  const connected = !!(wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions);

  // Pre-load SDK on mount so it's ready when user clicks
  useEffect(() => {
    preloadSdk().then(sdk => { sdkRef.current = sdk; });
  }, []);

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
      // Use cached SDK — no async import delay before signing
      const sdk = sdkRef.current ?? await preloadSdk();
      const provider = getProvider();
      return await sdk.SolanaStablecoin.create(provider as any, config as any, { programId: sdk.SSS_TOKEN_PROGRAM_ID });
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
