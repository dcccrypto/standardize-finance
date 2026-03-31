"use client";

import { useState, useEffect, useCallback } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider, BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  ComplianceModule,
  FeatureFlagsModule,
  SSS_TOKEN_PROGRAM_ID,
  SSS_TRANSFER_HOOK_PROGRAM_ID,
  CdpModule,
  ProbabilisticModule,
  AgentPaymentChannelModule,
  DisputePolicy,
  ApcProofType,
} from "@stbr/sss-token";
import { DEVNET_CONNECTION } from "@/lib/sss";

function makeAnchorWallet(wallet: ReturnType<typeof useWallet>) {
  if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) return null;
  return {
    publicKey: wallet.publicKey,
    signTransaction: wallet.signTransaction,
    signAllTransactions: wallet.signAllTransactions,
    payer: { publicKey: wallet.publicKey } as any,
  } as any;
}

export function useManagedCoin(mintAddress: string) {
  const wallet = useWallet();
  const { connection } = useConnection();

  const [featureFlags, setFeatureFlags] = useState<bigint | null>(null);
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blacklist, setBlacklist] = useState<PublicKey[]>([]);

  const anchorWallet = makeAnchorWallet(wallet);
  const provider = anchorWallet
    ? new AnchorProvider(connection, anchorWallet, { commitment: "confirmed" })
    : null;

  const mint = (() => {
    try { return new PublicKey(mintAddress); } catch { return null; }
  })();

  const ffModule = provider ? new FeatureFlagsModule(provider as any, SSS_TOKEN_PROGRAM_ID) : null;
  const compModule = provider && mint
    ? new ComplianceModule(provider as any, mint, SSS_TRANSFER_HOOK_PROGRAM_ID)
    : null;
  const cdpModule = provider && mint
    ? new CdpModule(provider as any, mint, SSS_TOKEN_PROGRAM_ID)
    : null;
  const pbsModule = provider
    ? new ProbabilisticModule(provider as any, SSS_TOKEN_PROGRAM_ID)
    : null;
  const apcModule = provider
    ? new AgentPaymentChannelModule(provider as any, SSS_TOKEN_PROGRAM_ID)
    : null;

  useEffect(() => {
    if (!ffModule || !mint) return;
    ffModule.getFeatureFlags(mint).then(setFeatureFlags).catch(() => {});
    compModule?.getBlacklist().then(setBlacklist).catch(() => {});
  }, [mintAddress, !!provider]);

  const run = useCallback(async (fn: () => Promise<string>) => {
    setLoading(true);
    setError(null);
    setTxHash(null);
    try {
      const sig = await fn();
      setTxHash(sig);
      return sig;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // --- Compliance ---
  const blacklistAdd = (address: string) => run(async () => {
    if (!compModule) throw new Error("Wallet not connected");
    const sig = await compModule.addToBlacklist(new PublicKey(address));
    const updated = await compModule.getBlacklist();
    setBlacklist(updated);
    return sig;
  });

  const blacklistRemove = (address: string) => run(async () => {
    if (!compModule) throw new Error("Wallet not connected");
    const sig = await compModule.removeFromBlacklist(new PublicKey(address));
    const updated = await compModule.getBlacklist();
    setBlacklist(updated);
    return sig;
  });

  const freezeAccount = (tokenAccount: string) => run(async () => {
    if (!compModule) throw new Error("Wallet not connected");
    return compModule.freezeAccount(new PublicKey(tokenAccount));
  });

  const thawAccount = (tokenAccount: string) => run(async () => {
    if (!compModule) throw new Error("Wallet not connected");
    return compModule.thawAccount(new PublicKey(tokenAccount));
  });

  // --- Feature Flags ---
  const setFlag = (flag: bigint) => run(async () => {
    if (!ffModule || !mint) throw new Error("Wallet not connected");
    const sig = await ffModule.setFeatureFlag({ mint, flag });
    const updated = await ffModule.getFeatureFlags(mint);
    setFeatureFlags(updated);
    return sig;
  });

  const clearFlag = (flag: bigint) => run(async () => {
    if (!ffModule || !mint) throw new Error("Wallet not connected");
    const sig = await ffModule.clearFeatureFlag({ mint, flag });
    const updated = await ffModule.getFeatureFlags(mint);
    setFeatureFlags(updated);
    return sig;
  });

  // --- PBS ---
  const commitProbabilistic = (
    conditionHashHex: string,
    amount: number,
    claimant: string,
    expirySlot: number,
    escrowTokenAccount: string,
  ) => run(async () => {
    if (!pbsModule || !mint || !wallet.publicKey) throw new Error("Wallet not connected");
    const conditionHash = Buffer.from(conditionHashHex.replace(/^0x/, ""), "hex");
    const result = await pbsModule.commitProbabilistic({
      mint,
      amount: new BN(amount),
      conditionHash,
      expirySlot: new BN(expirySlot),
      claimant: new PublicKey(claimant),
      escrowTokenAccount: new PublicKey(escrowTokenAccount),
      commitmentId: new BN(Date.now()),
    });
    return result.txSig;
  });

  // --- APC ---
  const openChannel = (
    counterparty: string,
    depositAmount: number,
    timeoutSlots: number,
    channelId: number
  ) => run(async () => {
    if (!apcModule || !mint || !wallet.publicKey) throw new Error("Wallet not connected");
    const result = await apcModule.openChannel({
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
    if (!apcModule || !mint || !wallet.publicKey) throw new Error("Wallet not connected");
    const taskHash = Buffer.from(taskHashHex.replace(/^0x/, ""), "hex");
    const outputHash = Buffer.from(outputHashHex.replace(/^0x/, ""), "hex");
    return apcModule.submitWorkProof(new BN(channelId), {
      mint,
      taskHash,
      outputHash,
      proofType: ApcProofType.HashProof,
    });
  });

  const forceCloseChannel = (channelId: number) => run(async () => {
    if (!apcModule || !mint || !wallet.publicKey) throw new Error("Wallet not connected");
    return apcModule.forceClose(new BN(channelId), { mint });
  });

  return {
    featureFlags,
    blacklist,
    loading,
    txHash,
    error,
    connected: !!provider,
    mint,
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
