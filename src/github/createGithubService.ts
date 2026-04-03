import { Octokit } from "octokit";

type OctokitLike = Pick<Octokit, "request">;

export type GithubService = {
  repository: {
    owner: string;
    repo: string;
  };
  commentOnIssue(input: {
    issueNumber: number;
    body: string;
  }): Promise<void>;
  commentOnPullRequest(input: {
    pullRequestNumber: number;
    body: string;
  }): Promise<void>;
  getPullRequestDiff(input: {
    pullRequestNumber: number;
  }): Promise<string>;
  mergePullRequest(input: {
    pullRequestNumber: number;
    commitTitle?: string;
  }): Promise<{ merged: boolean }>;
};

export const createGithubService = ({
  authToken,
  owner,
  repo,
  octokit = new Octokit({ auth: authToken }),
}: {
  authToken: string;
  owner: string;
  repo: string;
  octokit?: OctokitLike;
}): GithubService => ({
  repository: {
    owner,
    repo,
  },

  async commentOnIssue({ issueNumber, body }) {
    await octokit.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
      owner,
      repo,
      issue_number: issueNumber,
      body,
    });
  },

  async commentOnPullRequest({ pullRequestNumber, body }) {
    await octokit.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
      owner,
      repo,
      issue_number: pullRequestNumber,
      body,
    });
  },

  async getPullRequestDiff({ pullRequestNumber }) {
    const response = await octokit.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
      owner,
      repo,
      pull_number: pullRequestNumber,
      headers: {
        accept: "application/vnd.github.v3.diff",
      },
    });

    return typeof response.data === "string" ? response.data : "";
  },

  async mergePullRequest({ pullRequestNumber, commitTitle }) {
    const response = await octokit.request("PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge", {
      owner,
      repo,
      pull_number: pullRequestNumber,
      commit_title: commitTitle,
      merge_method: "squash",
    });

    return {
      merged: Boolean((response.data as { merged?: boolean }).merged),
    };
  },
});
