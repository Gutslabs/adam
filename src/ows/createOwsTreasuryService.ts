import {
  createPolicy,
  createWallet,
  getWallet,
  listPolicies,
  listWallets,
  type WalletInfo,
} from "@open-wallet-standard/core";
import { resolve } from "node:path";
import { createPublicClient, formatEther, formatUnits, http } from "viem";
import { baseSepolia } from "viem/chains";

import type { ProjectStore } from "../runtime/createProjectStore";
import policy from "./policy.json";

export type TreasurySnapshot = {
  configured: boolean;
  walletName: string;
  address: string | null;
  balanceEth: string | null;
  balanceUsdc: string | null;
  chain: string;
  routedRevenueUsd: number;
};

export type OwsTreasuryService = {
  ensureWallet(): WalletInfo | null;
  ensurePolicy(): void;
  getWalletInfo(): WalletInfo | null;
  routeIncomingPayment(input: {
    amountUsd: number;
    source: string;
    reference: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  getTreasurySnapshot(): Promise<TreasurySnapshot>;
};

const resolveVaultPath = (vaultPath = ".local/ows") => vaultPath;

export const createOwsTreasuryService = ({
  walletName = "automaintainer-agent",
  passphrase,
  vaultPath,
  rpcUrl,
  usdcContractAddress,
  projectStore,
}: {
  walletName?: string;
  passphrase?: string;
  vaultPath?: string;
  rpcUrl?: string;
  usdcContractAddress?: `0x${string}`;
  projectStore?: Pick<ProjectStore, "recordTreasuryCredit" | "getTreasuryCreditTotal">;
}): OwsTreasuryService => {
  const resolvedVaultPath = resolveVaultPath(vaultPath);

  return {
    ensureWallet() {
      if (!passphrase) {
        return null;
      }

      const existingWallet = listWallets(resolvedVaultPath).find(
        (wallet) => wallet.name === walletName,
      );

      if (existingWallet) {
        return existingWallet;
      }

      return createWallet(walletName, passphrase, 12, resolvedVaultPath);
    },

    ensurePolicy() {
      const policies = listPolicies(resolvedVaultPath);

      if (policies.some((entry: { id?: string }) => entry.id === policy.id)) {
        return;
      }

      try {
        createPolicy(
          JSON.stringify({
            version: policy.version,
            created_at: new Date().toISOString(),
            rules: [
              {
                id: policy.id,
                name: policy.name,
                executable: resolve(policy.executable),
                config: policy.config,
                action: policy.action,
              },
            ],
          }),
          resolvedVaultPath,
        );
      } catch (error) {
        console.warn("OWS policy registration skipped", error);
      }
    },

    getWalletInfo() {
      try {
        return getWallet(walletName, resolvedVaultPath);
      } catch {
        return null;
      }
    },

    async routeIncomingPayment({ amountUsd, source, reference, metadata = {} }) {
      if (!projectStore) {
        return;
      }

      await projectStore.recordTreasuryCredit({
        amountUsd,
        source,
        reference,
        metadata,
      });
    },

    async getTreasurySnapshot() {
      const routedRevenueUsd = projectStore
        ? await projectStore.getTreasuryCreditTotal()
        : 0;
      const wallet = this.getWalletInfo();
      const evmAccount =
        wallet?.accounts.find((account) => account.chainId === "eip155:84532") ??
        wallet?.accounts.find((account) => account.chainId.startsWith("eip155:")) ??
        null;

      if (!wallet || !evmAccount || !rpcUrl) {
        return {
          configured: wallet !== null,
          walletName,
          address: evmAccount?.address ?? null,
          balanceEth: null,
          balanceUsdc: null,
          chain: "eip155:84532",
          routedRevenueUsd,
        };
      }

      const client = createPublicClient({
        chain: baseSepolia,
        transport: http(rpcUrl),
      });

      const balance = await client.getBalance({
        address: evmAccount.address as `0x${string}`,
      });
      const usdcBalance =
        usdcContractAddress
          ? await client.readContract({
              address: usdcContractAddress,
              abi: [
                {
                  type: "function",
                  name: "balanceOf",
                  stateMutability: "view",
                  inputs: [{ name: "account", type: "address" }],
                  outputs: [{ name: "", type: "uint256" }],
                },
              ] as const,
              functionName: "balanceOf",
              args: [evmAccount.address as `0x${string}`],
            })
          : null;

      return {
        configured: true,
        walletName,
        address: evmAccount.address,
        balanceEth: formatEther(balance),
        balanceUsdc: usdcBalance === null ? null : formatUnits(usdcBalance, 6),
        chain: "eip155:84532",
        routedRevenueUsd,
      };
    },
  };
};
