const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.1-8b-instruct";

type IssueTriageInput = {
  title: string;
  body: string;
};

export type IssueTriageResult = {
  complexity: "Low" | "Med" | "High";
  bountyUsdc: number;
  model: string;
  rawResponse: string;
};

export type IssueTriageService = {
  analyzeIssue(input: IssueTriageInput): Promise<IssueTriageResult>;
};

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

type OpenRouterMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type OpenRouterResponse = {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const ISSUE_TRIAGE_SYSTEM_PROMPT =
  "Analyze the GitHub issue and estimate its implementation complexity. " +
  'Return ONLY valid JSON in this exact shape: {"complexity":"Low|Med|High","bounty_usdc":20}. ' +
  "The bounty must be an integer between 5 and 50.";

const normalizeComplexity = (value: unknown): IssueTriageResult["complexity"] => {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";

  if (normalized === "low") {
    return "Low";
  }

  if (normalized === "medium" || normalized === "med") {
    return "Med";
  }

  return "High";
};

const normalizeBounty = (value: unknown) => {
  const bounty = typeof value === "number" ? Math.round(value) : Number.NaN;

  if (!Number.isFinite(bounty)) {
    throw new Error("OpenRouter returned an invalid bounty");
  }

  return Math.min(50, Math.max(5, bounty));
};

const extractJsonObject = (value: string) => {
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");

  if (start === -1 || end === -1 || end < start) {
    throw new Error("OpenRouter did not return JSON");
  }

  return value.slice(start, end + 1);
};

const buildMessages = ({ title, body }: IssueTriageInput): OpenRouterMessage[] => [
  {
    role: "system",
    content: ISSUE_TRIAGE_SYSTEM_PROMPT,
  },
  {
    role: "user",
    content: `Title: ${title}\nBody: ${body || "(empty)"}`,
  },
];

export const createIssueTriageService = ({
  apiKey,
  model = DEFAULT_OPENROUTER_MODEL,
  fetchImpl = fetch,
  siteUrl = "https://github.com/Gutslabs/adam",
  appName = "AutoMaintainer",
}: {
  apiKey: string;
  model?: string;
  fetchImpl?: FetchLike;
  siteUrl?: string;
  appName?: string;
}): IssueTriageService => ({
  async analyzeIssue({ title, body }) {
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
        messages: buildMessages({ title, body }),
        temperature: 0,
        max_tokens: 120,
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenRouter request failed with status ${response.status}`);
    }

    const data = (await response.json()) as OpenRouterResponse;
    const content = data.choices?.[0]?.message?.content;

    if (typeof content !== "string" || content.trim().length === 0) {
      throw new Error("OpenRouter returned an empty message");
    }

    const parsed = JSON.parse(extractJsonObject(content)) as {
      complexity?: unknown;
      bounty_usdc?: unknown;
    };

    return {
      complexity: normalizeComplexity(parsed.complexity),
      bountyUsdc: normalizeBounty(parsed.bounty_usdc),
      model: typeof data.model === "string" ? data.model : model,
      rawResponse: content,
    };
  },
});
