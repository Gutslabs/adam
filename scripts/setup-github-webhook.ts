import { config as loadDotenv } from "dotenv";

loadDotenv({
  path: ".env.local",
  quiet: true,
});

type GithubHook = {
  id: number;
  active: boolean;
  events: string[];
  config: {
    url?: string;
    content_type?: string;
  };
};

const owner = Bun.env.GITHUB_OWNER ?? "Gutslabs";
const repo = Bun.env.GITHUB_REPO ?? "adam";
const webhookSecret = Bun.env.GITHUB_WEBHOOK_SECRET;
const rawTarget = Bun.argv[2] ?? Bun.env.NGROK_URL;

if (!rawTarget) {
  throw new Error(
    "Missing webhook target URL. Pass the ngrok URL as the first argument or set NGROK_URL.",
  );
}

if (!webhookSecret) {
  throw new Error(
    "Missing GITHUB_WEBHOOK_SECRET in .env.local. Generate a local secret before configuring the webhook.",
  );
}

const normalizeWebhookUrl = (value: string) => {
  const trimmed = value.trim().replace(/\/+$/, "");

  if (trimmed.endsWith("/api/webhooks/github")) {
    return trimmed;
  }

  return `${trimmed}/api/webhooks/github`;
};

const webhookUrl = normalizeWebhookUrl(rawTarget);
const managedEvents = ["issues", "pull_request"];

const tokenResult = Bun.spawnSync({
  cmd: ["gh", "auth", "token"],
  stdout: "pipe",
  stderr: "pipe",
});

if (tokenResult.exitCode !== 0) {
  throw new Error(
    `Failed to read the GitHub CLI token: ${tokenResult.stderr.toString().trim()}`,
  );
}

const githubToken = tokenResult.stdout.toString().trim();

const headers = {
  Accept: "application/vnd.github+json",
  Authorization: `Bearer ${githubToken}`,
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "automaintainer-webhook-setup",
};

const hooksResponse = await fetch(
  `https://api.github.com/repos/${owner}/${repo}/hooks`,
  {
    headers,
  },
);

if (!hooksResponse.ok) {
  throw new Error(
    `Failed to list repository hooks (${hooksResponse.status}): ${await hooksResponse.text()}`,
  );
}

const hooks = (await hooksResponse.json()) as GithubHook[];
const existingHook = hooks.find((hook) => {
  const configuredUrl = hook.config.url;

  if (!configuredUrl) {
    return false;
  }

  const normalizedUrl = normalizeWebhookUrl(configuredUrl);

  return (
    normalizedUrl.endsWith("/api/webhooks/github") &&
    managedEvents.every((event) => hook.events.includes(event))
  );
});
const payload = {
  name: "web",
  active: true,
  events: managedEvents,
  config: {
    url: webhookUrl,
    content_type: "json",
    secret: webhookSecret,
    insecure_ssl: "0",
  },
};

const targetUrl = existingHook
  ? `https://api.github.com/repos/${owner}/${repo}/hooks/${existingHook.id}`
  : `https://api.github.com/repos/${owner}/${repo}/hooks`;
const method = existingHook ? "PATCH" : "POST";

const writeResponse = await fetch(targetUrl, {
  method,
  headers: {
    ...headers,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

if (!writeResponse.ok) {
  throw new Error(
    `Failed to ${existingHook ? "update" : "create"} the webhook (${writeResponse.status}): ${await writeResponse.text()}`,
  );
}

const hook = (await writeResponse.json()) as GithubHook;

console.log(
  JSON.stringify(
    {
      ok: true,
      action: existingHook ? "updated" : "created",
      repo: `${owner}/${repo}`,
      webhookId: hook.id,
      webhookUrl,
      active: hook.active,
      events: hook.events,
    },
    null,
    2,
  ),
);
