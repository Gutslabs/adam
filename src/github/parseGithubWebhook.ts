type GithubWebhookPayload = Record<string, unknown>;

export type PingWebhook = {
  type: "ping";
  zen: string | null;
};

export type IssueOpenedWebhook = {
  type: "issues.opened";
  repositoryOwner: string;
  repositoryName: string;
  repositoryFullName: string;
  issueNumber: number;
  issueTitle: string;
  issueBody: string;
};

export type PullRequestWebhook = {
  type: "pull_request.opened" | "pull_request.synchronize";
  repositoryOwner: string;
  repositoryName: string;
  repositoryFullName: string;
  pullRequestNumber: number;
  pullRequestTitle: string;
  pullRequestBody: string;
  headRef: string;
};

type IgnoredWebhook = {
  type: "ignored";
  event: string;
  action: string | null;
};

export type ParsedGithubWebhook =
  | PingWebhook
  | IssueOpenedWebhook
  | PullRequestWebhook
  | IgnoredWebhook;

const asRecord = (value: unknown): GithubWebhookPayload | null =>
  value !== null && typeof value === "object"
    ? (value as GithubWebhookPayload)
    : null;

const asString = (value: unknown) => (typeof value === "string" ? value : "");
const asNullableString = (value: unknown) =>
  typeof value === "string" ? value : null;
const asNumber = (value: unknown) => (typeof value === "number" ? value : 0);
const parseRepository = (payload: GithubWebhookPayload) => {
  const repository = asRecord(payload.repository);

  return {
    repositoryOwner: asString(asRecord(repository?.owner)?.login),
    repositoryName: asString(repository?.name),
    repositoryFullName: asString(repository?.full_name),
  };
};

export const parseGithubWebhook = ({
  event,
  payload,
}: {
  event: string;
  payload: GithubWebhookPayload;
}): ParsedGithubWebhook => {
  if (event === "ping") {
    return {
      type: "ping",
      zen: asNullableString(payload.zen),
    };
  }

  if (event === "issues" && payload.action === "opened") {
    const issue = asRecord(payload.issue);

    return {
      type: "issues.opened",
      ...parseRepository(payload),
      issueNumber: asNumber(issue?.number),
      issueTitle: asString(issue?.title),
      issueBody: asString(issue?.body),
    };
  }

  if (
    event === "pull_request" &&
    (payload.action === "opened" || payload.action === "synchronize")
  ) {
    const pullRequest = asRecord(payload.pull_request);

    return {
      type: `pull_request.${payload.action}`,
      ...parseRepository(payload),
      pullRequestNumber: asNumber(pullRequest?.number ?? payload.number),
      pullRequestTitle: asString(pullRequest?.title),
      pullRequestBody: asString(pullRequest?.body),
      headRef: asString(asRecord(pullRequest?.head)?.ref),
    };
  }

  return {
    type: "ignored",
    event,
    action: asNullableString(payload.action),
  };
};
