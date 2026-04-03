"use client";

import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { createAppKit } from "@reown/appkit/react";
import { baseSepolia } from "@reown/appkit/networks";

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

export const networks = [baseSepolia] as [typeof baseSepolia];

export const wagmiAdapter = projectId
  ? new WagmiAdapter({
      projectId,
      networks,
      ssr: true,
    })
  : null;

if (projectId && wagmiAdapter) {
  createAppKit({
    adapters: [wagmiAdapter],
    projectId,
    networks,
    metadata: {
      name: "Adam",
      description: "Adam repository treasury dashboard",
      url: "https://github.com/Gutslabs/adam",
      icons: [],
    },
    features: {
      analytics: false,
    },
  });
}

export const walletConnectEnabled = Boolean(projectId && wagmiAdapter);
