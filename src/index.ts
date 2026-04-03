import { config as loadDotenv } from "dotenv";

import { createApp } from "./app";
import { createGithubService } from "./github/createGithubService";
import { createIssueTriageService } from "./openrouter/createIssueTriageService";
import { createPullRequestReviewService } from "./openrouter/createPullRequestReviewService";
import { createPayoutService, createViemExecutor } from "./payout/createPayoutService";
import { createProjectStore } from "./runtime/createProjectStore";
import { createPullRequestSandboxService } from "./sandbox/createPullRequestSandboxService";
import { createOwsTreasuryService } from "./ows/createOwsTreasuryService";

loadDotenv({
  path: ".env.local",
  quiet: true,
});

const port = Number(Bun.env.PORT ?? "3000");
const openRouterApiKey = Bun.env.OPENROUTER_API_KEY;
const githubOwner = Bun.env.GITHUB_OWNER ?? "Gutslabs";
const githubRepo = Bun.env.GITHUB_REPO ?? "adam";
const githubRepoUrl = `https://github.com/${githubOwner}/${githubRepo}`;
const projectStoreDriver = Bun.env.PROJECT_STORE_DRIVER;
const fixedBountyUsdc = Bun.env.FIXED_BOUNTY_USDC
  ? Number(Bun.env.FIXED_BOUNTY_USDC)
  : undefined;
const projectStore = createProjectStore({
  driver: projectStoreDriver === "supabase" ? "supabase" : "sqlite",
  path: Bun.env.PROJECT_STORE_SQLITE_PATH,
  supabaseUrl: Bun.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseKey:
    Bun.env.SUPABASE_SECRET_KEY ?? Bun.env.SUPABASE_SERVICE_ROLE_KEY,
  supabaseSchema: Bun.env.SUPABASE_SCHEMA,
});

const issueTriageService = openRouterApiKey
  ? createIssueTriageService({
      apiKey: openRouterApiKey,
      model: Bun.env.OPENROUTER_MODEL,
      siteUrl: githubRepoUrl,
    })
  : undefined;

const pullRequestReviewService = openRouterApiKey
  ? createPullRequestReviewService({
      apiKey: openRouterApiKey,
      model: Bun.env.OPENROUTER_REVIEW_MODEL,
      siteUrl: githubRepoUrl,
    })
  : undefined;

const githubService = Bun.env.GITHUB_PAT
  ? createGithubService({
      authToken: Bun.env.GITHUB_PAT,
      owner: githubOwner,
      repo: githubRepo,
    })
  : undefined;

const sandboxService =
  Bun.env.E2B_API_KEY || Bun.env.E2B_API_TOKEN
    ? createPullRequestSandboxService({
        apiKey: Bun.env.E2B_API_KEY ?? Bun.env.E2B_API_TOKEN,
      })
    : undefined;

const treasuryService = createOwsTreasuryService({
  walletName: Bun.env.OWS_WALLET_NAME,
  passphrase: Bun.env.OWS_PASSPHRASE,
  vaultPath: Bun.env.OWS_VAULT_PATH,
  rpcUrl: Bun.env.RPC_URL,
  usdcContractAddress: Bun.env.USDC_CONTRACT_ADDRESS as `0x${string}` | undefined,
  projectStore,
});

if (Bun.env.OWS_PASSPHRASE) {
  treasuryService.ensureWallet();
  treasuryService.ensurePolicy();
}

const payoutService =
  Bun.env.OWS_PASSPHRASE &&
  Bun.env.RPC_URL &&
  Bun.env.USDC_CONTRACT_ADDRESS
    ? createPayoutService({
        executor: createViemExecutor({
          walletName: Bun.env.OWS_WALLET_NAME ?? "automaintainer-agent",
          passphrase: Bun.env.OWS_PASSPHRASE,
          rpcUrl: Bun.env.RPC_URL,
          usdcContractAddress: Bun.env.USDC_CONTRACT_ADDRESS as `0x${string}`,
          vaultPath: Bun.env.OWS_VAULT_PATH,
        }),
        projectStore,
      })
    : undefined;

const xmtpService = Bun.env.XMTP_PRIVATE_KEY
  ? (
      await import("./xmtp/createXmtpService")
    ).createXmtpService({
      privateKey: Bun.env.XMTP_PRIVATE_KEY as `0x${string}`,
      env: Bun.env.XMTP_ENV === "production" ? "production" : "dev",
    })
  : undefined;

const app = createApp({
  githubWebhookSecret: Bun.env.GITHUB_WEBHOOK_SECRET,
  issueTriageService,
  pullRequestReviewService,
  sandboxService,
  githubService,
  payoutService,
  xmtpService,
  treasuryService,
  projectStore,
  x402PriceUsd: Number(Bun.env.X402_PRICE_USD ?? "0.01"),
  x402VerificationSecret:
    Bun.env.X402_VERIFICATION_SECRET ?? Bun.env.GITHUB_WEBHOOK_SECRET,
  fixedBountyUsdc:
    typeof fixedBountyUsdc === "number" && Number.isFinite(fixedBountyUsdc)
      ? fixedBountyUsdc
      : undefined,
});

console.log(`adam listening on http://localhost:${port}`);

const treasurySnapshot = await treasuryService.getTreasurySnapshot();
console.log("treasury snapshot", treasurySnapshot);

Bun.serve({
  port,
  fetch: app.fetch,
});
