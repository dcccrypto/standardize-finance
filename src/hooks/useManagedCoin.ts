"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider, BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

// Pre-load SDK at module level — avoids async import delay before wallet signing
let sdkPromise: Promise<typeof import("@stbr/sss-token")> | null = null;
function preloadSdk() {
  if (!sdkPromise) sdkPromise = import("@stbr/sss-token");
  return sdkPromise;
}

export function useManagedCoin(mintAddress: string) {
  const wallet = useWallet();
  const { connection } = useConnection();
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [featureFlags, setFeatureFlags] = useState<bigint | null>(null);
  const [blacklist, setBlacklist] = useState<PublicKey[]>([]);
  const sdkRef = useRef<typeof import("@stbr/sss-token") | null>(null);

  // Pre-load SDK on mount
  useEffect(() => {
    preloadSdk().then(sdk => { sdkRef.current = sdk; });
  }, []);

  const connected = !!(wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions);

  const getMint = () => {
    try { return new PublicKey(mintAddress); } catch { return null; }
  };

  // Lazy provider — only created when we actually need to transact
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

  // Lazy module factories — imported dynamically to avoid bundler constructor issues
  const getComplianceModule = useCallback(async () => {
    const { ComplianceModule, SSS_TRANSFER_HOOK_PROGRAM_ID } = sdkRef.current ?? await preloadSdk();
    const mint = getMint();
    if (!mint) throw new Error("Invalid mint address");
    return new ComplianceModule(getProvider() as any, mint, SSS_TRANSFER_HOOK_PROGRAM_ID);
  }, [getProvider, mintAddress]);

  const getFeatureFlagsModule = useCallback(async () => {
    const { FeatureFlagsModule, SSS_TOKEN_PROGRAM_ID } = sdkRef.current ?? await preloadSdk();
    return new FeatureFlagsModule(getProvider() as any, SSS_TOKEN_PROGRAM_ID);
  }, [getProvider]);

  const getPbsModule = useCallback(async () => {
    const { ProbabilisticModule, SSS_TOKEN_PROGRAM_ID } = sdkRef.current ?? await preloadSdk();
    return new ProbabilisticModule(getProvider() as any, SSS_TOKEN_PROGRAM_ID);
  }, [getProvider]);

  const getApcModule = useCallback(async () => {
    const { AgentPaymentChannelModule, SSS_TOKEN_PROGRAM_ID } = sdkRef.current ?? await preloadSdk();
    return new AgentPaymentChannelModule(getProvider() as any, SSS_TOKEN_PROGRAM_ID);
  }, [getProvider]);

  const run = useCallback(async (fn: () => Promise<string>) => {
    setLoading(true);
    setError(null);
    setTxHash(null);
    try {
      const sig = await fn();
      setTxHash(sig);
      return sig;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Load feature flags on demand
  const loadFeatureFlags = useCallback(async () => {
    if (!connected) return;
    try {
      const { FeatureFlagsModule, SSS_TOKEN_PROGRAM_ID } = sdkRef.current ?? await preloadSdk();
      const mint = getMint();
      if (!mint) return;
      const ff = new FeatureFlagsModule(getProvider() as any, SSS_TOKEN_PROGRAM_ID);
      const flags = await ff.getFeatureFlags(mint);
      setFeatureFlags(flags);
    } catch { /* ignore */ }
  }, [connected, getProvider, mintAddress]);

  const loadBlacklist = useCallback(async () => {
    if (!connected) return;
    try {
      const comp = await getComplianceModule();
      const list = await comp.getBlacklist();
      setBlacklist(list);
    } catch { /* ignore */ }
  }, [connected, getComplianceModule]);

  // Compliance
  const blacklistAdd = (address: string) => run(async () => {
    const comp = await getComplianceModule();
    const sig = await comp.addToBlacklist(new PublicKey(address));
    loadBlacklist();
    return sig;
  });

  const blacklistRemove = (address: string) => run(async () => {
    const comp = await getComplianceModule();
    const sig = await comp.removeFromBlacklist(new PublicKey(address));
    loadBlacklist();
    return sig;
  });

  const freezeAccount = (tokenAccount: string) => run(async () => {
    const comp = await getComplianceModule();
    return comp.freezeAccount(new PublicKey(tokenAccount));
  });

  const thawAccount = (tokenAccount: string) => run(async () => {
    const comp = await getComplianceModule();
    return comp.thawAccount(new PublicKey(tokenAccount));
  });

  // Feature flags
  const setFlag = (flag: bigint) => run(async () => {
    const ff = await getFeatureFlagsModule();
    const mint = getMint()!;
    const sig = await ff.setFeatureFlag({ mint, flag });
    loadFeatureFlags();
    return sig;
  });

  const clearFlag = (flag: bigint) => run(async () => {
    const ff = await getFeatureFlagsModule();
    const mint = getMint()!;
    const sig = await ff.clearFeatureFlag({ mint, flag });
    loadFeatureFlags();
    return sig;
  });

  // PBS
  const commitProbabilistic = (
    conditionHashHex: string,
    amount: number,
    claimant: string,
    expirySlot: number,
    escrowTokenAccount: string,
  ) => run(async () => {
    const pbs = await getPbsModule();
    const mint = getMint()!;
    const result = await pbs.commitProbabilistic({
      mint,
      amount: new BN(amount),
      conditionHash: Buffer.from(conditionHashHex.replace(/^0x/, ""), "hex"),
      expirySlot: new BN(expirySlot),
      claimant: new PublicKey(claimant),
      escrowTokenAccount: new PublicKey(escrowTokenAccount),
      commitmentId: new BN(Date.now()),
    });
    return result.txSig;
  });

  // APC
  const openChannel = (
    counterparty: string,
    depositAmount: number,
    timeoutSlots: number,
    channelId: number,
  ) => run(async () => {
    const { DisputePolicy } = sdkRef.current ?? await preloadSdk();
    const apc = await getApcModule();
    const mint = getMint()!;
    const result = await apc.openChannel({
      mint,
      counterparty: new PublicKey(counterparty),
      deposit: new BN(depositAmount),
      disputePolicy: DisputePolicy.TimeoutFallback,
      timeoutSlots: new BN(timeoutSlots),
      channelId: new BN(channelId),
    });
    return result.txSig;
  });

  const submitWorkProof = (channelId: number, taskHashHex: string, outputHashHex: string) => run(async () => {
    const { ApcProofType } = sdkRef.current ?? await preloadSdk();
    const apc = await getApcModule();
    const mint = getMint()!;
    return apc.submitWorkProof(new BN(channelId), {
      mint,
      taskHash: Buffer.from(taskHashHex.replace(/^0x/, ""), "hex"),
      outputHash: Buffer.from(outputHashHex.replace(/^0x/, ""), "hex"),
      proofType: ApcProofType.HashProof,
    });
  });

  const forceCloseChannel = (channelId: number) => run(async () => {
    const apc = await getApcModule();
    const mint = getMint()!;
    return apc.forceClose(new BN(channelId), { mint });
  });

  return {
    featureFlags,
    blacklist,
    loading,
    txHash,
    error,
    connected,
    loadFeatureFlags,
    loadBlacklist,
    blacklistAdd,
    blacklistRemove,
    freezeAccount,
    thawAccount,
    setFlag,
    clearFlag,
    commitProbabilistic,
    openChannel,
    submitWorkProof,
    forceCloseChannel,
  };
}
