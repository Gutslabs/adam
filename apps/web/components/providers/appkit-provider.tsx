"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";

import { wagmiAdapter, walletConnectEnabled } from "@/lib/appkit";

const queryClient = new QueryClient();

export const AppKitProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  if (!walletConnectEnabled || !wagmiAdapter) {
    return <>{children}</>;
  }

  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
};
