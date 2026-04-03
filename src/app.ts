import { Hono } from "hono";

import { agentProfile, getAgentMood } from "./agent/agentProfile";
import { createGithubWebhookWorkflow } from "./github/createGithubWebhookWorkflow";
import { parseGithubWebhook } from "./github/parseGithubWebhook";
import type { GithubService } from "./github/createGithubService";
import { verifyGithubWebhookSignature } from "./github/verifyGithubWebhookSignature";
import type { PullRequestReviewService } from "./openrouter/createPullRequestReviewService";
import type { IssueTriageService } from "./openrouter/createIssueTriageService";
import type { PayoutService } from "./payout/createPayoutService";
import { createProjectStore, type ProjectStore } from "./runtime/createProjectStore";
import type { PullRequestSandboxService } from "./sandbox/createPullRequestSandboxService";
import { createX402Middleware } from "./x402/createX402Middleware";
import type { XmtpService } from "./xmtp/createXmtpService";
import type { OwsTreasuryService } from "./ows/createOwsTreasuryService";

type AppConfig = {
  githubWebhookSecret?: string;
  issueTriageService?: IssueTriageService;
  pullRequestReviewService?: PullRequestReviewService;
  sandboxService?: PullRequestSandboxService;
  githubService?: GithubService;
  payoutService?: PayoutService;
  xmtpService?: XmtpService;
  treasuryService?: OwsTreasuryService;
  projectStore?: ProjectStore;
  x402PriceUsd?: number;
  x402VerificationSecret?: string;
  fixedBountyUsdc?: number;
};

export const createApp = ({
  githubWebhookSecret,
  issueTriageService,
  pullRequestReviewService,
  sandboxService,
  githubService,
  payoutService,
  xmtpService,
  treasuryService,
  projectStore = createProjectStore({ driver: "sqlite", path: ":memory:" }),
  x402PriceUsd = 0.01,
  x402VerificationSecret,
  fixedBountyUsdc,
}: AppConfig = {}) => {
  const app = new Hono();
  const configuredRepositoryFullName = githubService
    ? `${githubService.repository.owner}/${githubService.repository.repo}`
    : null;
  const webhookWorkflow = createGithubWebhookWorkflow({
    issueTriageService,
    pullRequestReviewService,
    sandboxService,
    githubService,
    payoutService,
    xmtpService,
    projectStore,
    fixedBountyUsdc,
  });

  app.get("/", (c) =>
    c.json({
      name: "Adam",
      status: "booting",
      docs: "/health",
    }),
  );

  app.get("/health", (c) =>
    c.json({
      ok: true,
      service: "adam",
      integrations: {
        githubWebhook: Boolean(githubWebhookSecret),
        githubApi: Boolean(githubService),
        issueTriage: Boolean(issueTriageService),
        pullRequestReview: Boolean(pullRequestReviewService),
        sandbox: Boolean(sandboxService),
        payout: Boolean(payoutService),
        treasury: Boolean(treasuryService),
      },
      storage: {
        driver: projectStore.driver,
      },
    }),
  );

  app.get("/api/v1/dashboard/state", async (c) => {
    const [activity, pnl, payouts, treasury] = await Promise.all([
      projectStore.listActivity(),
      projectStore.getPnlSummary(),
      projectStore.getPayoutSummary(),
      treasuryService?.getTreasurySnapshot() ??
        Promise.resolve({
          configured: false,
          walletName: "automaintainer-agent",
          address: null,
          balanceEth: null,
          balanceUsdc: null,
          chain: "eip155:84532",
          routedRevenueUsd: 0,
        }),
    ]);

    return c.json({
      ok: true,
      agent: {
        name: agentProfile.name,
        bio: agentProfile.bio,
        mood: getAgentMood(activity.length),
      },
      config: {
        fixedBountyUsdc:
          typeof fixedBountyUsdc === "number" ? fixedBountyUsdc : null,
        storeDriver: projectStore.driver,
      },
      treasury,
      pnl,
      payouts,
      activity,
    });
  });

  app.use(
    "/api/v1/execute-task",
    createX402Middleware({
      priceUsd: x402PriceUsd,
      projectStore,
      treasuryService,
      verificationSecret: x402VerificationSecret,
    }),
  );

  app.post("/api/v1/execute-task", async (c) => {
    const payload = (await c.req.json()) as {
      task?: string;
      issueTitle?: string;
      issueBody?: string;
    };

    if (payload.task !== "price-issue" || !payload.issueTitle) {
      return c.json(
        {
          ok: false,
          error: "unsupported_task",
        },
        400,
      );
    }

    const triage = issueTriageService
      ? await issueTriageService.analyzeIssue({
          title: payload.issueTitle,
          body: payload.issueBody ?? "",
        })
      : null;

    await projectStore.recordActivity({
      kind: "api",
      message: `Executed paid task: ${payload.task}`,
      metadata: {
        issueTitle: payload.issueTitle,
      },
    });

    return c.json({
      ok: true,
      task: payload.task,
      triage,
    });
  });

  app.post("/api/webhooks/github", async (c) => {
    if (!githubWebhookSecret) {
      return c.json({ ok: false, error: "github_webhook_secret_missing" }, 503);
    }

    const signature = c.req.header("x-hub-signature-256");

    if (!signature) {
      return c.json({ ok: false, error: "github_signature_missing" }, 401);
    }

    const event = c.req.header("x-github-event");

    if (!event) {
      return c.json({ ok: false, error: "github_event_missing" }, 400);
    }

    const rawBody = await c.req.text();

    if (
      !verifyGithubWebhookSignature({
        secret: githubWebhookSecret,
        payload: rawBody,
        signature,
      })
    ) {
      return c.json({ ok: false, error: "github_signature_invalid" }, 401);
    }

    let payload: Record<string, unknown>;

    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return c.json({ ok: false, error: "github_payload_invalid" }, 400);
    }

    const parsedWebhook = parseGithubWebhook({ event, payload });
    const isRepositoryScopedEvent =
      parsedWebhook.type === "issues.opened" ||
      parsedWebhook.type === "pull_request.opened" ||
      parsedWebhook.type === "pull_request.synchronize";

    if (
      configuredRepositoryFullName &&
      isRepositoryScopedEvent &&
      parsedWebhook.repositoryFullName &&
      parsedWebhook.repositoryFullName !== configuredRepositoryFullName
    ) {
      return c.json(
        {
          ok: true,
          status: "ignored",
          reason: "repository_mismatch",
          repository: parsedWebhook.repositoryFullName,
          expectedRepository: configuredRepositoryFullName,
        },
        202,
      );
    }

    if (parsedWebhook.type === "ping") {
      return c.json(
        {
          ok: true,
          event: "ping",
          zen: parsedWebhook.zen,
        },
        200,
      );
    }

    if (parsedWebhook.type === "issues.opened") {
      const triage = await webhookWorkflow.handleIssueOpened(parsedWebhook);

      return c.json(
        {
          ok: true,
          status: "accepted",
          job: "issue_triage",
          repository: parsedWebhook.repositoryFullName,
          issueNumber: parsedWebhook.issueNumber,
          issueTitle: parsedWebhook.issueTitle,
          hasBody: parsedWebhook.issueBody.length > 0,
          triage,
        },
        202,
      );
    }

    if (
      parsedWebhook.type === "pull_request.opened" ||
      parsedWebhook.type === "pull_request.synchronize"
    ) {
      const result = await webhookWorkflow.handlePullRequest(parsedWebhook);

      return c.json(
        {
          ok: true,
          status: "accepted",
          job: "pull_request_review",
          repository: parsedWebhook.repositoryFullName,
          action: parsedWebhook.type.replace("pull_request.", ""),
          pullRequestNumber: parsedWebhook.pullRequestNumber,
          pullRequestTitle: parsedWebhook.pullRequestTitle,
          hasBody: parsedWebhook.pullRequestBody.length > 0,
          walletAddress: result.walletAddress,
          linkedIssueNumbers: result.linkedIssueNumbers,
          review: result.review,
          validation: result.validation,
          merged: result.merged,
          payout: result.payout,
          deferred: result.deferred,
        },
        202,
      );
    }

    if (parsedWebhook.type === "ignored") {
      return c.json(
        {
          ok: true,
          status: "ignored",
          event: parsedWebhook.event,
          action: parsedWebhook.action,
        },
        202,
      );
    }

    return c.json({ ok: false, error: "github_webhook_unhandled" }, 500);
  });

  return app;
};
