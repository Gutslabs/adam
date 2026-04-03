import { DEFAULT_OPENROUTER_MODEL } from "./createIssueTriageService";

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export class OpenRouterRateLimitError extends Error {
  constructor(message = "OpenRouter rate limited the request") {
    super(message);
    this.name = "OpenRouterRateLimitError";
  }
}

export type PullRequestReviewInput = {
  title: string;
  description: string;
  diff: string;
};

export type PullRequestReviewResult = {
  safe: boolean;
  summary: string;
  riskFlags: string[];
  model: string;
  rawResponse: string;
};

export type PullRequestReviewService = {
  reviewPullRequest(input: PullRequestReviewInput): Promise<PullRequestReviewResult>;
};

type OpenRouterResponse = {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const REVIEW_SYSTEM_PROMPT =
  "You are reviewing a pull request for malicious code, supply-chain abuse, secret exfiltration, or unsafe behavior. " +
  'Return ONLY JSON in this exact shape: {"safe":true,"summary":"...","risk_flags":["..."]}.';

const extractJsonObject = (value: string) => {
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");

  if (start === -1 || end === -1 || end < start) {
    throw new Error("OpenRouter did not return JSON");
  }

  return value.slice(start, end + 1);
};

export const createPullRequestReviewService = ({
  apiKey,
  model = "anthropic/claude-3.5-sonnet",
  fetchImpl = fetch,
  siteUrl = "https://github.com/Gutslabs/adam",
  appName = "AutoMaintainer",
}: {
  apiKey: string;
  model?: string;
  fetchImpl?: FetchLike;
  siteUrl?: string;
  appName?: string;
}): PullRequestReviewService => ({
  async reviewPullRequest({ title, description, diff }) {
    const response = await fetchImpl(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": siteUrl,
        "X-OpenRouter-Title": appName,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: REVIEW_SYSTEM_PROMPT,
          },
          {
            role: "user",
            content: `Title: ${title}\nDescription: ${description || "(empty)"}\nDiff:\n${diff}`,
          },
        ],
        temperature: 0,
        max_tokens: 240,
        stream: false,
      }),
    });

    if (response.status === 429) {
      throw new OpenRouterRateLimitError();
    }

    if (!response.ok) {
      throw new Error(`OpenRouter request failed with status ${response.status}`);
    }

    const data = (await response.json()) as OpenRouterResponse;
    const content = data.choices?.[0]?.message?.content;

    if (typeof content !== "string" || content.trim().length === 0) {
      throw new Error("OpenRouter returned an empty review");
    }

    const parsed = JSON.parse(extractJsonObject(content)) as {
      safe?: unknown;
      summary?: unknown;
      risk_flags?: unknown;
    };

    return {
      safe: parsed.safe === true,
      summary:
        typeof parsed.summary === "string"
          ? parsed.summary
          : "Review completed without a structured summary.",
      riskFlags: Array.isArray(parsed.risk_flags)
        ? parsed.risk_flags.filter((flag): flag is string => typeof flag === "string")
        : [],
      model: typeof data.model === "string" ? data.model : DEFAULT_OPENROUTER_MODEL,
      rawResponse: content,
    };
  },
});
