import { getAddress, isAddress } from "viem";

export const extractContributorWallet = (pullRequestBody: string) => {
  const walletMatch = pullRequestBody.match(/0x[a-fA-F0-9]{40}/);

  if (!walletMatch) {
    return null;
  }

  return isAddress(walletMatch[0]) ? getAddress(walletMatch[0]) : null;
};
