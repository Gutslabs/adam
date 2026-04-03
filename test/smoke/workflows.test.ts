import { describe, expect, it } from "bun:test";

import { createApp } from "../../src/app";
import type { GithubService } from "../../src/github/createGithubService";
import { OpenRouterRateLimitError } from "../../src/openrouter/createPullRequestReviewService";
import { createOwsTreasuryService } from "../../src/ows/createOwsTreasuryService";
import { evaluateSpendPolicy } from "../../src/ows/evaluateSpendPolicy";
import { toUsdcUnits } from "../../src/payout/createPayoutService";
import { createProjectStore } from "../../src/runtime/createProjectStore";
import { createPullRequestSandboxService } from "../../src/sandbox/createPullRequestSandboxService";
import { signGithubWebhookPayload } from "../../src/github/verifyGithubWebhookSignature";
import { signX402PaymentProof } from "../../src/x402/createX402Middleware";

const githubSecret = "workflow-secret";

const signedHeaders = (event: string, payload: string) => ({
  "content-type": "application/json",
  "x-github-event": event,
  "x-hub-signature-256": signGithubWebhookPayload({
    secret: githubSecret,
    payload,
  }),
});

describe("workflow smoke regression", () => {
  it("stores issue bounties and posts a GitHub comment", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const issueComments: Array<{ issueNumber: number; body: string }> = [];
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      issueTriageService: {
        analyzeIssue: async () => ({
          complexity: "High",
          bountyUsdc: 35,
          model: "meta-llama/llama-3.1-8b-instruct",
          rawResponse: '{"complexity":"High","bounty_usdc":35}',
        }),
      },
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async ({ issueNumber, body }) => {
          issueComments.push({ issueNumber, body });
        },
        commentOnPullRequest: async () => {},
        getPullRequestDiff: async () => "",
        mergePullRequest: async () => ({ merged: false }),
      } satisfies GithubService,
    });
    const payload = JSON.stringify({
      action: "opened",
      issue: {
        number: 12,
        title: "Add pricing memory",
        body: "We need to persist bounty offers before merge time.",
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("issues", payload),
      body: payload,
    });

    expect(response.status).toBe(202);
    expect(issueComments).toHaveLength(1);
    expect(issueComments[0]?.issueNumber).toBe(12);
    expect(issueComments[0]?.body).toContain("35 USDC");
    expect(await projectStore.getIssueBounty(12)).toEqual({
      issueNumber: 12,
      complexity: "High",
      bountyUsdc: 35,
      model: "meta-llama/llama-3.1-8b-instruct",
      createdAt: expect.any(String),
    });

    projectStore.close();
  });

  it("blocks PRs that do not include a contributor wallet", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const pullRequestComments: string[] = [];
    let merged = false;
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async ({ body }) => {
          pullRequestComments.push(body);
        },
        getPullRequestDiff: async () => "diff --git a/file.ts b/file.ts",
        mergePullRequest: async () => {
          merged = true;
          return { merged: true };
        },
      } satisfies GithubService,
    });
    const payload = JSON.stringify({
      action: "opened",
      number: 5,
      pull_request: {
        number: 5,
        title: "Fixes #12 but no wallet",
        body: "Fixes #12",
        head: {
          ref: "feature/no-wallet",
        },
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", payload),
      body: payload,
    });

    const body = (await response.json()) as {
      merged: boolean;
    };

    expect(response.status).toBe(202);
    expect(body.merged).toBe(false);
    expect(merged).toBe(false);
    expect(pullRequestComments).toHaveLength(1);
    expect(pullRequestComments[0]).toContain("could not find an EVM wallet");

    projectStore.close();
  });

  it("merges, pays, and sends XMTP when a PR passes review", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    await projectStore.saveIssueBounty({
      issueNumber: 42,
      complexity: "Med",
      bountyUsdc: 20,
      model: "meta-llama/llama-3.1-8b-instruct",
    });

    const pullRequestComments: string[] = [];
    const xmtpMessages: string[] = [];
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async ({ body }) => {
          pullRequestComments.push(body);
        },
        getPullRequestDiff: async () => "diff --git a/src/index.ts b/src/index.ts",
        mergePullRequest: async () => ({ merged: true }),
      } satisfies GithubService,
      pullRequestReviewService: {
        reviewPullRequest: async () => ({
          safe: true,
          summary: "No malicious code found.",
          riskFlags: [],
          model: "anthropic/claude-3.5-sonnet",
          rawResponse: '{"safe":true}',
        }),
      },
      sandboxService: {
        validatePullRequest: async () => ({
          passed: true,
          stdout: "bun test\n1 pass",
          stderr: "",
          commands: ["git clone", "bun install", "bun test"],
          sandboxId: "sbx_123",
          failureReason: null,
        }),
      },
      payoutService: {
        payContributor: async () => ({
          paid: true,
          txHash: "0xabc123",
          reason: null,
        }),
      },
      xmtpService: {
        sendDirectMessage: async ({ message }) => {
          xmtpMessages.push(message);
        },
      },
    });
    const payload = JSON.stringify({
      action: "synchronize",
      number: 7,
      pull_request: {
        number: 7,
        title: "Implement secure webhook ingestion",
        body: "Fixes #42\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/webhook",
        },
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", payload),
      body: payload,
    });

    const body = (await response.json()) as {
      merged: boolean;
      payout: {
        paid: boolean;
        txHash: string;
        reason: string | null;
      } | null;
    };

    expect(response.status).toBe(202);
    expect(body.merged).toBe(true);
    expect(body.payout).toEqual({
      paid: true,
      txHash: "0xabc123",
      reason: null,
    });
    expect(pullRequestComments.at(-1)).toContain("Bounty Paid");
    expect(xmtpMessages).toEqual([
      "Your PR was merged by AutoMaintainer. Bounties have been transferred!",
    ]);
    expect(await projectStore.listActivity()).toContainEqual(
      expect.objectContaining({
        kind: "payout",
        message: "Paid 20 USDC for PR #7",
        metadata: expect.objectContaining({
          amountUsdc: 20,
          issueNumber: 42,
          pullRequestNumber: 7,
          txHash: "0xabc123",
          walletAddress: "0x1234567890AbcdEF1234567890aBcdef12345678",
        }),
      }),
    );

    projectStore.close();
  });

  it("supports fractional USDC amounts and fixed bounty overrides", async () => {
    expect(toUsdcUnits(0.5)).toBe(500000n);

    const projectStore = createProjectStore({ path: ":memory:" });
    const issueComments: Array<{ issueNumber: number; body: string }> = [];
    const paidAmounts: number[] = [];
    const app = createApp({
      githubWebhookSecret: githubSecret,
      fixedBountyUsdc: 0.5,
      projectStore,
      issueTriageService: {
        analyzeIssue: async () => ({
          complexity: "High",
          bountyUsdc: 35,
          model: "meta-llama/llama-3.1-8b-instruct",
          rawResponse: '{"complexity":"High","bounty_usdc":35}',
        }),
      },
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async ({ issueNumber, body }) => {
          issueComments.push({ issueNumber, body });
        },
        commentOnPullRequest: async () => {},
        getPullRequestDiff: async () => "diff --git a/README.md b/README.md",
        mergePullRequest: async () => ({ merged: true }),
      } satisfies GithubService,
      pullRequestReviewService: {
        reviewPullRequest: async () => ({
          safe: true,
          summary: "No malicious code found.",
          riskFlags: [],
          model: "anthropic/claude-3.5-sonnet",
          rawResponse: '{"safe":true}',
        }),
      },
      sandboxService: {
        validatePullRequest: async () => ({
          passed: true,
          stdout: "bun test\n1 pass",
          stderr: "",
          commands: ["git clone", "bun install", "bun test"],
          sandboxId: "sbx_fixed",
          failureReason: null,
        }),
      },
      payoutService: {
        payContributor: async ({ amountUsdc }) => {
          paidAmounts.push(amountUsdc);
          return {
            paid: true,
            txHash: "0xfixed",
            reason: null,
          };
        },
      },
    });

    const issuePayload = JSON.stringify({
      action: "opened",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      issue: {
        number: 55,
        title: "Explain the demo flow",
        body: "We need repo-specific docs for the PR demo.",
      },
    });

    const issueResponse = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("issues", issuePayload),
      body: issuePayload,
    });

    expect(issueResponse.status).toBe(202);
    expect(issueComments.at(-1)?.body).toContain("0.5 USDC");
    expect(await projectStore.getIssueBounty(55)).toEqual({
      issueNumber: 55,
      complexity: "High",
      bountyUsdc: 0.5,
      model: "meta-llama/llama-3.1-8b-instruct",
      createdAt: expect.any(String),
    });

    const pullRequestPayload = JSON.stringify({
      action: "opened",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      number: 8,
      pull_request: {
        number: 8,
        title: "Document the demo system",
        body: "Fixes #55\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/docs-demo",
        },
      },
    });

    const pullRequestResponse = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", pullRequestPayload),
      body: pullRequestPayload,
    });

    expect(pullRequestResponse.status).toBe(202);
    expect(paidAmounts).toEqual([0.5]);

    projectStore.close();
  });

  it("defers PR review when OpenRouter is rate limited", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const pullRequestComments: string[] = [];
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async ({ body }) => {
          pullRequestComments.push(body);
        },
        getPullRequestDiff: async () => "diff --git a/file.ts b/file.ts",
        mergePullRequest: async () => ({ merged: false }),
      } satisfies GithubService,
      pullRequestReviewService: {
        reviewPullRequest: async () => {
          throw new OpenRouterRateLimitError();
        },
      },
      sandboxService: {
        validatePullRequest: async () => ({
          passed: true,
          stdout: "bun test\n1 pass",
          stderr: "",
          commands: ["git clone", "bun install", "bun test"],
          sandboxId: "sbx_rate_limit",
          failureReason: null,
        }),
      },
    });
    const payload = JSON.stringify({
      action: "opened",
      number: 11,
      pull_request: {
        number: 11,
        title: "Fixes #42 with wallet",
        body: "Fixes #42\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/rate-limit",
        },
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", payload),
      body: payload,
    });

    const body = (await response.json()) as {
      deferred: boolean;
    };

    expect(response.status).toBe(202);
    expect(body.deferred).toBe(true);
    expect(pullRequestComments.at(-1)).toContain("rate limited");

    projectStore.close();
  });

  it("blocks automated merge when required safety checks are unavailable", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const pullRequestComments: string[] = [];
    let merged = false;
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async ({ body }) => {
          pullRequestComments.push(body);
        },
        getPullRequestDiff: async () => "diff --git a/file.ts b/file.ts",
        mergePullRequest: async () => {
          merged = true;
          return { merged: true };
        },
      } satisfies GithubService,
    });
    const payload = JSON.stringify({
      action: "opened",
      number: 12,
      pull_request: {
        number: 12,
        title: "Fixes #42 with wallet",
        body: "Fixes #42\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/missing-safety-checks",
        },
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", payload),
      body: payload,
    });

    const body = (await response.json()) as {
      merged: boolean;
    };

    expect(response.status).toBe(202);
    expect(body.merged).toBe(false);
    expect(merged).toBe(false);
    expect(pullRequestComments.at(-1)).toContain("Automated merge is paused");
    expect(pullRequestComments.at(-1)).toContain("AI review");
    expect(pullRequestComments.at(-1)).toContain("sandbox validation");

    projectStore.close();
  });

  it("comments clearly when E2B validation times out", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const pullRequestComments: string[] = [];
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async ({ body }) => {
          pullRequestComments.push(body);
        },
        getPullRequestDiff: async () => "diff --git a/file.ts b/file.ts",
        mergePullRequest: async () => ({ merged: false }),
      } satisfies GithubService,
      pullRequestReviewService: {
        reviewPullRequest: async () => ({
          safe: true,
          summary: "No malicious code found.",
          riskFlags: [],
          model: "anthropic/claude-3.5-sonnet",
          rawResponse: '{"safe":true}',
        }),
      },
      sandboxService: {
        validatePullRequest: async () => ({
          passed: false,
          stdout: "",
          stderr: "timed out waiting for bun test",
          commands: ["git clone", "bun install", "bun test"],
          sandboxId: "sbx_timeout",
          failureReason: "timeout",
        }),
      },
    });
    const payload = JSON.stringify({
      action: "opened",
      number: 13,
      pull_request: {
        number: 13,
        title: "Fixes #42 with wallet",
        body: "Fixes #42\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/timeout",
        },
      },
    });

    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: signedHeaders("pull_request", payload),
      body: payload,
    });

    const body = (await response.json()) as {
      merged: boolean;
      validation: {
        failureReason: string | null;
      } | null;
    };

    expect(response.status).toBe(202);
    expect(body.merged).toBe(false);
    expect(body.validation?.failureReason).toBe("timeout");
    expect(pullRequestComments.at(-1)).toContain("timeout");

    projectStore.close();
  });

  it("bootstraps bun inside the E2B sandbox before install and test", async () => {
    const executedCommands: string[] = [];
    const sandboxService = createPullRequestSandboxService({
      apiKey: "test-key",
      sandboxFactory: async () => ({
        sandboxId: "sbx_bootstrap",
        commands: {
          run: async (command) => {
            executedCommands.push(command);
            return {
              stdout: "ok",
              stderr: "",
              exitCode: 0,
            };
          },
        },
        close: async () => {},
      }),
    });

    const result = await sandboxService.validatePullRequest({
      repoUrl: "https://github.com/Gutslabs/adam-test.git",
      headRef: "docs/readme-demo-flow",
    });

    expect(result.passed).toBe(true);
    expect(executedCommands).toHaveLength(4);
    expect(executedCommands[1]).toContain("command -v bun");
    expect(executedCommands[2]).toContain("bun install");
    expect(executedCommands[3]).toContain("bun test");
  });

  it("requires a verified x402 payment proof and records revenue when paid", async () => {
    const projectStore = createProjectStore({ path: ":memory:" });
    const x402VerificationSecret = "x402-proof-secret";
    const app = createApp({
      githubWebhookSecret: githubSecret,
      projectStore,
      treasuryService: createOwsTreasuryService({ projectStore }),
      x402VerificationSecret,
      issueTriageService: {
        analyzeIssue: async () => ({
          complexity: "Low",
          bountyUsdc: 5,
          model: "meta-llama/llama-3.1-8b-instruct",
          rawResponse: '{"complexity":"Low","bounty_usdc":5}',
        }),
      },
    });

    const missingPayment = await app.request("/api/v1/execute-task", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        task: "price-issue",
        issueTitle: "Need pricing",
      }),
    });

    expect(missingPayment.status).toBe(402);

    const unverifiedPayment = await app.request("/api/v1/execute-task", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-x402-payment": "0.01",
      },
      body: JSON.stringify({
        task: "price-issue",
        issueTitle: "Need pricing",
      }),
    });

    expect(unverifiedPayment.status).toBe(401);

    const timestamp = Date.now().toString();
    const proof = signX402PaymentProof({
      secret: x402VerificationSecret,
      method: "POST",
      path: "/api/v1/execute-task",
      paymentAmount: "0.01",
      timestamp,
    });

    const paidResponse = await app.request("/api/v1/execute-task", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-x402-payment": "0.01",
        "x-x402-timestamp": timestamp,
        "x-x402-proof": proof,
      },
      body: JSON.stringify({
        task: "price-issue",
        issueTitle: "Need pricing",
        issueBody: "Paid endpoint should return triage.",
      }),
    });

    expect(paidResponse.status).toBe(200);
    expect(await paidResponse.json()).toMatchObject({
      ok: true,
      task: "price-issue",
      triage: {
        complexity: "Low",
        bountyUsdc: 5,
      },
    });
    expect(await projectStore.getPnlSummary()).toEqual({
      revenueUsd: 0.01,
      expenseUsd: 0,
      netUsd: 0.01,
    });
    expect(await projectStore.getTreasuryCreditTotal()).toBe(0.01);

    projectStore.close();
  });

  it("enforces the spend policy limits", () => {
    expect(
      evaluateSpendPolicy({
        amountUsd: 20,
        testsPassed: true,
        dailySpentUsd: 100,
      }),
    ).toEqual({
      allow: true,
      reason: null,
    });

    expect(
      evaluateSpendPolicy({
        amountUsd: 60,
        testsPassed: true,
        dailySpentUsd: 0,
      }),
    ).toEqual({
      allow: false,
      reason: "max_single_spend_exceeded",
    });

    expect(
      evaluateSpendPolicy({
        amountUsd: 20,
        testsPassed: false,
        dailySpentUsd: 0,
      }),
    ).toEqual({
      allow: false,
      reason: "tests_passed_required",
    });
  });
});
