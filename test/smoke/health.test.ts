import { describe, expect, it } from "bun:test";

import { createApp } from "../../src/app";
import { signGithubWebhookPayload } from "../../src/github/verifyGithubWebhookSignature";
import { createIssueTriageService } from "../../src/openrouter/createIssueTriageService";

describe("smoke regression", () => {
  it("returns a healthy response", async () => {
    const app = createApp();
    const response = await app.request("/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      service: "adam",
      integrations: {
        githubWebhook: false,
        githubApi: false,
        issueTriage: false,
        pullRequestReview: false,
        sandbox: false,
        payout: false,
        treasury: false,
      },
      storage: {
        driver: "sqlite",
      },
    });
  });

  it("rejects webhook requests when the secret is missing", async () => {
    const app = createApp();
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "ping",
      },
      body: JSON.stringify({ zen: "keep it logically awesome" }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      error: "github_webhook_secret_missing",
    });
  });

  it("accepts a valid signed GitHub ping event", async () => {
    const secret = "test-secret";
    const payload = JSON.stringify({ zen: "keep it logically awesome" });
    const app = createApp({ githubWebhookSecret: secret });
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "ping",
        "x-hub-signature-256": signGithubWebhookPayload({ secret, payload }),
      },
      body: payload,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      event: "ping",
      zen: "keep it logically awesome",
    });
  });

  it("extracts issue data from issues.opened events", async () => {
    const secret = "test-secret";
    const payload = JSON.stringify({
      action: "opened",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      issue: {
        number: 42,
        title: "Add autonomous issue pricing",
        body: "The agent should estimate complexity and suggest a bounty.",
      },
    });
    const app = createApp({ githubWebhookSecret: secret });
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "issues",
        "x-hub-signature-256": signGithubWebhookPayload({ secret, payload }),
      },
      body: payload,
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({
      ok: true,
      status: "accepted",
      job: "issue_triage",
      repository: "Gutslabs/adam",
      issueNumber: 42,
      issueTitle: "Add autonomous issue pricing",
      hasBody: true,
      triage: null,
    });
  });

  it("returns triage details when an issue triage service is configured", async () => {
    const secret = "test-secret";
    const payload = JSON.stringify({
      action: "opened",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      issue: {
        number: 9,
        title: "Estimate bounty for webhook processing",
        body: "We need AI-based triage before commenting on GitHub issues.",
      },
    });
    const app = createApp({
      githubWebhookSecret: secret,
      issueTriageService: {
        analyzeIssue: async () => ({
          complexity: "Med",
          bountyUsdc: 20,
          model: "meta-llama/llama-3.1-8b-instruct",
          rawResponse: '{"complexity":"Med","bounty_usdc":20}',
        }),
      },
    });
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "issues",
        "x-hub-signature-256": signGithubWebhookPayload({ secret, payload }),
      },
      body: payload,
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({
      ok: true,
      status: "accepted",
      job: "issue_triage",
      repository: "Gutslabs/adam",
      issueNumber: 9,
      issueTitle: "Estimate bounty for webhook processing",
      hasBody: true,
      triage: {
        complexity: "Med",
        bountyUsdc: 20,
        model: "meta-llama/llama-3.1-8b-instruct",
        rawResponse: '{"complexity":"Med","bounty_usdc":20}',
      },
    });
  });

  it("extracts pull request data from synchronize events", async () => {
    const secret = "test-secret";
    const payload = JSON.stringify({
      action: "synchronize",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      number: 7,
      pull_request: {
        title: "Implement secure webhook ingestion",
        body: "Wallet: 0x1234",
      },
    });
    const app = createApp({ githubWebhookSecret: secret });
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "pull_request",
        "x-hub-signature-256": signGithubWebhookPayload({ secret, payload }),
      },
      body: payload,
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({
      ok: true,
      status: "accepted",
      job: "pull_request_review",
      repository: "Gutslabs/adam",
      action: "synchronize",
      pullRequestNumber: 7,
      pullRequestTitle: "Implement secure webhook ingestion",
      hasBody: true,
      walletAddress: null,
      linkedIssueNumbers: [],
      review: null,
      validation: null,
      merged: false,
      payout: null,
      deferred: false,
    });
  });

  it("ignores webhooks from repositories outside the configured target", async () => {
    const secret = "test-secret";
    const payload = JSON.stringify({
      action: "opened",
      repository: {
        full_name: "Gutslabs/adam",
        name: "adam",
        owner: {
          login: "Gutslabs",
        },
      },
      pull_request: {
        number: 21,
        title: "Should be ignored",
        body: "Fixes #1\nWallet: 0x1234567890abcdef1234567890abcdef12345678",
        head: {
          ref: "feature/ignored",
        },
      },
    });
    const app = createApp({
      githubWebhookSecret: secret,
      githubService: {
        repository: { owner: "Gutslabs", repo: "adam-test" },
        commentOnIssue: async () => {},
        commentOnPullRequest: async () => {},
        getPullRequestDiff: async () => "",
        mergePullRequest: async () => ({ merged: false }),
      },
    });
    const response = await app.request("/api/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "pull_request",
        "x-hub-signature-256": signGithubWebhookPayload({ secret, payload }),
      },
      body: payload,
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({
      ok: true,
      status: "ignored",
      reason: "repository_mismatch",
      repository: "Gutslabs/adam",
      expectedRepository: "Gutslabs/adam-test",
    });
  });

  it("parses and clamps OpenRouter issue triage responses", async () => {
    const requests: RequestInit[] = [];
    const service = createIssueTriageService({
      apiKey: "openrouter-test-key",
      fetchImpl: async (_input, init) => {
        requests.push(init ?? {});

        return new Response(
          JSON.stringify({
            model: "meta-llama/llama-3.1-8b-instruct",
            choices: [
              {
                message: {
                  content: '{"complexity":"medium","bounty_usdc":73}',
                },
              },
            ],
          }),
          {
            status: 200,
            headers: {
              "content-type": "application/json",
            },
          },
        );
      },
    });

    const result = await service.analyzeIssue({
      title: "Add issue valuation",
      body: "We need a cheap, fast triage path before deep review.",
    });

    expect(result).toEqual({
      complexity: "Med",
      bountyUsdc: 50,
      model: "meta-llama/llama-3.1-8b-instruct",
      rawResponse: '{"complexity":"medium","bounty_usdc":73}',
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.method).toBe("POST");
    expect(requests[0]?.headers).toEqual({
      Authorization: "Bearer openrouter-test-key",
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/Gutslabs/adam",
      "X-OpenRouter-Title": "AutoMaintainer",
    });
  });
});
