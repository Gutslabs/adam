import { Client, createBackend, type Identifier } from "@xmtp/node-sdk";
import { hexToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";

type XmtpClientLike = {
  conversations: {
    createDm(inboxId: string): Promise<{
      send(content: string): Promise<string>;
    }>;
  };
};

export type XmtpService = {
  sendDirectMessage(input: {
    walletAddress: `0x${string}`;
    message: string;
  }): Promise<void>;
};

type Signer = {
  type: "EOA";
  signMessage: (message: string) => Promise<Uint8Array>;
  getIdentifier: () => Promise<Identifier>;
};

const createSigner = (privateKey: `0x${string}`): Signer => {
  const account = privateKeyToAccount(privateKey);

  return {
    type: "EOA",
    signMessage: async (message) =>
      hexToBytes(await account.signMessage({ message })),
    getIdentifier: async () => ({
      identifier: account.address,
      identifierKind: 0,
    } satisfies Identifier),
  };
};

export const createXmtpService = ({
  privateKey,
  env = "dev",
  clientFactory = async (signer: Signer) => {
    const clientOptions = {
      backend: await createBackend({ env }),
      dbPath: null,
    } as unknown as Parameters<typeof Client.create>[1];

    return (await Client.create(signer, clientOptions)) as unknown as XmtpClientLike;
  },
}: {
  privateKey: `0x${string}`;
  env?: "dev" | "production";
  clientFactory?: (signer: Signer) => Promise<XmtpClientLike>;
}): XmtpService => ({
  async sendDirectMessage({ walletAddress, message }) {
    const client = await clientFactory(createSigner(privateKey));
    const conversation = await client.conversations.createDm(walletAddress);
    await conversation.send(message);
  },
});
