import { config as loadDotenv } from "dotenv";

import { createOwsTreasuryService } from "../src/ows/createOwsTreasuryService";

loadDotenv({
  path: ".env.local",
  quiet: true,
});

const treasuryService = createOwsTreasuryService({
  walletName: Bun.env.OWS_WALLET_NAME,
  passphrase: Bun.env.OWS_PASSPHRASE,
  vaultPath: Bun.env.OWS_VAULT_PATH,
  rpcUrl: Bun.env.RPC_URL,
});

const wallet = treasuryService.ensureWallet();
treasuryService.ensurePolicy();
const snapshot = await treasuryService.getTreasurySnapshot();

console.log(
  JSON.stringify(
    {
      wallet,
      snapshot,
    },
    null,
    2,
  ),
);
