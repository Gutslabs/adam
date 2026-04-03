import { exportWallet, getWallet } from "@open-wallet-standard/core";
import { createPublicClient, createWalletClient, encodeFunctionData, http, parseUnits } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

import { evaluateSpendPolicy } from "../ows/evaluateSpendPolicy";
import type { ProjectStore } from "../runtime/createProjectStore";

const erc20Abi = [
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export type PayoutResult = {
  paid: boolean;
  txHash: string | null;
  reason: string | null;
};

export type PayoutService = {
  payContributor(input: {
    walletAddress: `0x${string}`;
    amountUsdc: number;
    testsPassed: boolean;
    reference: string;
  }): Promise<PayoutResult>;
};

export const toUsdcUnits = (amountUsdc: number) => parseUnits(amountUsdc.toString(), 6);

type ViemExecutor = {
  transferUsdc(input: {
    walletAddress: `0x${string}`;
    amountUsdc: number;
  }): Promise<{ txHash: string }>;
};

export const createViemExecutor = ({
  walletName,
  passphrase,
  rpcUrl,
  usdcContractAddress,
  vaultPath = ".local/ows",
}: {
  walletName: string;
  passphrase: string;
  rpcUrl: string;
  usdcContractAddress: `0x${string}`;
  vaultPath?: string;
}): ViemExecutor => ({
  async transferUsdc({ walletAddress, amountUsdc }) {
    const wallet = getWallet(walletName, vaultPath);
    const mnemonic = exportWallet(wallet.id, passphrase, vaultPath);
    const account = mnemonicToAccount(mnemonic);
    const publicClient = createPublicClient({
      chain: baseSepolia,
      transport: http(rpcUrl),
    });
    const walletClient = createWalletClient({
      account,
      chain: baseSepolia,
      transport: http(rpcUrl),
    });
    const amount = toUsdcUnits(amountUsdc);
    const nonce = await publicClient.getTransactionCount({
      address: account.address,
    });
    const gas = await publicClient.estimateGas({
      account,
      to: usdcContractAddress,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [walletAddress, amount],
      }),
    });

    const txHash = await walletClient.sendTransaction({
      account,
      to: usdcContractAddress,
      nonce,
      gas,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [walletAddress, amount],
      }),
    });

    await publicClient.waitForTransactionReceipt({ hash: txHash });

    return { txHash };
  },
});

export const createPayoutService = ({
  executor,
  projectStore,
}: {
  executor: ViemExecutor;
  projectStore: ProjectStore;
}): PayoutService => ({
  async payContributor({ walletAddress, amountUsdc, testsPassed, reference }) {
    const dailySpentUsd = await projectStore.getDailyExpenseTotal();
    const decision = evaluateSpendPolicy({
      amountUsd: amountUsdc,
      testsPassed,
      dailySpentUsd,
    });

    if (!decision.allow) {
      return {
        paid: false,
        txHash: null,
        reason: decision.reason,
      };
    }

    const { txHash } = await executor.transferUsdc({
      walletAddress,
      amountUsdc,
    });

    await projectStore.recordExpense({
      amountUsd: amountUsdc,
      source: "bounty_payout",
      reference,
      metadata: {
        walletAddress,
        txHash,
      },
    });

    return {
      paid: true,
      txHash,
      reason: null,
    };
  },
});
