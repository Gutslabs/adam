"use client";

import { useAppKit, useAppKitAccount } from "@reown/appkit/react";

import { Button } from "@/components/ui/button";
import { walletConnectEnabled } from "@/lib/appkit";

export const SponsorAgentButton = ({
  address,
}: {
  address: string | null;
}) => {
  const appKit = walletConnectEnabled ? useAppKit() : null;
  const account = walletConnectEnabled ? useAppKitAccount() : null;

  if (!walletConnectEnabled) {
    return (
      <div className="flex flex-col gap-3">
        <Button
          className="w-full sm:w-auto"
          variant="secondary"
          onClick={() => {
            if (address) {
              void navigator.clipboard.writeText(address);
            }
          }}
        >
          {address ? "Copy Adam treasury address" : "Configure funding"}
        </Button>
        <p className="text-sm leading-6 text-[color:var(--text-secondary)]">
          Copy the address and fund the treasury manually on Base Sepolia.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button className="w-full sm:w-auto" onClick={() => appKit?.open()}>
        {account?.isConnected ? "Manage funding wallet" : "Fund Adam"}
      </Button>
      <p className="text-sm leading-6 text-[color:var(--text-secondary)]">
        Connect via AppKit and send testnet USDC to the treasury address.
      </p>
    </div>
  );
};
