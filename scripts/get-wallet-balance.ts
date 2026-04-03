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
  usdcContractAddress: Bun.env.USDC_CONTRACT_ADDRESS as `0x${string}` | undefined,
});

console.log(JSON.stringify(await treasuryService.getTreasurySnapshot(), null, 2));
