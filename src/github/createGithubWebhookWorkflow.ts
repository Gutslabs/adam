import { extractContributorWallet } from "./extractContributorWallet";
import { extractLinkedIssueNumbers } from "./extractLinkedIssueNumbers";
import {
  formatBountyPaidComment,
  formatIssueBountyComment,
  formatMissingWalletComment,
  formatMissingSafetyChecksComment,
  formatRateLimitComment,
  formatReviewFailureComment,
  formatSandboxFailureComment,
} from "./formatGithubComments";
import type { GithubService } from "./createGithubService";
import type { IssueOpenedWebhook, PullRequestWebhook } from "./parseGithubWebhook";
import { OpenRouterRateLimitError, type PullRequestReviewService } from "../openrouter/createPullRequestReviewService";
import type { IssueTriageService } from "../openrouter/createIssueTriageService";
import type { PayoutService } from "../payout/createPayoutService";
import type { ProjectStore } from "../runtime/createProjectStore";
import type { PullRequestSandboxService } from "../sandbox/createPullRequestSandboxService";
import type { XmtpService } from "../xmtp/createXmtpService";

export const createGithubWebhookWorkflow = ({
  issueTriageService,
  pullRequestReviewService,
  sandboxService,
  githubService,
  payoutService,
  xmtpService,
  projectStore,
  fixedBountyUsdc,
}: {
  issueTriageService?: IssueTriageService;
  pullRequestReviewService?: PullRequestReviewService;
  sandboxService?: PullRequestSandboxService;
  githubService?: GithubService;
  payoutService?: PayoutService;
  xmtpService?: XmtpService;
  projectStore: ProjectStore;
  fixedBountyUsdc?: number;
}) => ({
  async handleIssueOpened(webhook: IssueOpenedWebhook) {
    const triage = issueTriageService
      ? await issueTriageService.analyzeIssue({
          title: webhook.issueTitle,
          body: webhook.issueBody,
        })
      : null;
    const offeredTriage =
      triage && typeof fixedBountyUsdc === "number"
        ? {
            ...triage,
            bountyUsdc: fixedBountyUsdc,
          }
        : triage;

    if (offeredTriage) {
      await projectStore.saveIssueBounty({
        issueNumber: webhook.issueNumber,
        complexity: offeredTriage.complexity,
        bountyUsdc: offeredTriage.bountyUsdc,
        model: offeredTriage.model,
      });
    }

    if (offeredTriage && githubService) {
      await githubService.commentOnIssue({
        issueNumber: webhook.issueNumber,
        body: formatIssueBountyComment(offeredTriage),
      });
    }

    await projectStore.recordActivity({
      kind: "issue",
      message: `Priced issue #${webhook.issueNumber} at ${offeredTriage?.bountyUsdc ?? 0} USDC`,
      metadata: {
        issueNumber: webhook.issueNumber,
        complexity: offeredTriage?.complexity ?? null,
      },
    });

    return offeredTriage;
  },

  async handlePullRequest(webhook: PullRequestWebhook) {
    const walletAddress = extractContributorWallet(webhook.pullRequestBody);
    const linkedIssueNumbers = extractLinkedIssueNumbers(webhook.pullRequestBody);
    const linkedBounty =
      linkedIssueNumbers.length > 0
        ? await projectStore.getIssueBounty(linkedIssueNumbers[0]!)
        : null;

    if (!walletAddress && githubService) {
      await githubService.commentOnPullRequest({
        pullRequestNumber: webhook.pullRequestNumber,
        body: formatMissingWalletComment(),
      });

      await projectStore.recordActivity({
        kind: "pull_request",
        message: `Blocked PR #${webhook.pullRequestNumber} because the wallet address is missing`,
      });

      return {
        walletAddress,
        linkedIssueNumbers,
        linkedBounty,
        review: null,
        validation: null,
        merged: false,
        payout: null,
        deferred: false,
      };
    }

    const missingSafetyChecks = [
      !pullRequestReviewService ? "AI review" : null,
      !sandboxService ? "sandbox validation" : null,
    ].filter(Boolean) as string[];

    if (githubService && missingSafetyChecks.length > 0) {
      await githubService.commentOnPullRequest({
        pullRequestNumber: webhook.pullRequestNumber,
        body: formatMissingSafetyChecksComment(missingSafetyChecks),
      });

      await projectStore.recordActivity({
        kind: "pull_request",
        message: `Blocked PR #${webhook.pullRequestNumber} because required safety checks are unavailable`,
        metadata: {
          walletAddress,
          missingSafetyChecks,
        },
      });

      return {
        walletAddress,
        linkedIssueNumbers,
        linkedBounty,
        review: null,
        validation: null,
        merged: false,
        payout: null,
        deferred: false,
      };
    }

    const diff = githubService
      ? await githubService.getPullRequestDiff({
          pullRequestNumber: webhook.pullRequestNumber,
        })
      : "";

    let review = null;

    if (pullRequestReviewService) {
      try {
        review = await pullRequestReviewService.reviewPullRequest({
          title: webhook.pullRequestTitle,
          description: webhook.pullRequestBody,
          diff,
        });
      } catch (error) {
        if (error instanceof OpenRouterRateLimitError) {
          if (githubService) {
            await githubService.commentOnPullRequest({
              pullRequestNumber: webhook.pullRequestNumber,
              body: formatRateLimitComment(),
            });
          }

          await projectStore.recordActivity({
            kind: "pull_request",
            message: `Deferred PR #${webhook.pullRequestNumber} due to OpenRouter rate limits`,
          });

          return {
            walletAddress,
            linkedIssueNumbers,
            linkedBounty,
            review: null,
            validation: null,
            merged: false,
            payout: null,
            deferred: true,
          };
        }

        throw error;
      }
    }

    const validation =
      sandboxService && githubService
        ? await sandboxService.validatePullRequest({
            repoUrl: githubService.repository.owner
              ? `https://github.com/${githubService.repository.owner}/${githubService.repository.repo}.git`
              : "",
            headRef: webhook.headRef,
          })
        : null;

    if (
      !review ||
      review.safe !== true ||
      !validation ||
      validation.passed !== true
    ) {
      if (githubService) {
        await githubService.commentOnPullRequest({
          pullRequestNumber: webhook.pullRequestNumber,
          body:
            validation && !validation.passed
              ? formatSandboxFailureComment(validation)
              : formatReviewFailureComment(
                  review ?? {
                    safe: false,
                    summary: "Review unavailable",
                    riskFlags: [],
                    model: "",
                    rawResponse: "",
                  },
                  validation,
                ),
        });
      }

      await projectStore.recordActivity({
        kind: "pull_request",
        message: `Blocked PR #${webhook.pullRequestNumber} after review`,
        metadata: {
          walletAddress,
          reviewSafe: review?.safe ?? null,
          sandboxPassed: validation?.passed ?? null,
        },
      });

      return {
        walletAddress,
        linkedIssueNumbers,
        linkedBounty,
        review,
        validation,
        merged: false,
        payout: null,
        deferred: false,
      };
    }

    let merged = false;

    if (githubService) {
      const mergeResult = await githubService.mergePullRequest({
        pullRequestNumber: webhook.pullRequestNumber,
        commitTitle: `Merge PR #${webhook.pullRequestNumber}: ${webhook.pullRequestTitle}`,
      });
      merged = mergeResult.merged;
    }

    let payout = null;

    if (
      merged &&
      walletAddress &&
      linkedBounty &&
      payoutService &&
      review?.safe === true &&
      validation?.passed === true
    ) {
      const payoutAmountUsdc =
        typeof fixedBountyUsdc === "number"
          ? fixedBountyUsdc
          : linkedBounty.bountyUsdc;

      payout = await payoutService.payContributor({
        walletAddress,
        amountUsdc: payoutAmountUsdc,
        testsPassed: validation?.passed === true,
        reference: `pr-${webhook.pullRequestNumber}`,
      });

      if (payout.paid && githubService && payout.txHash) {
        await githubService.commentOnPullRequest({
          pullRequestNumber: webhook.pullRequestNumber,
          body: formatBountyPaidComment({
            amountUsdc: payoutAmountUsdc,
            txHash: payout.txHash,
          }),
        });
      }

      if (payout.paid && payout.txHash) {
        await projectStore.recordActivity({
          kind: "payout",
          message: `Paid ${payoutAmountUsdc} USDC for PR #${webhook.pullRequestNumber}`,
          metadata: {
            amountUsdc: payoutAmountUsdc,
            issueNumber: linkedIssueNumbers[0] ?? null,
            pullRequestNumber: webhook.pullRequestNumber,
            txHash: payout.txHash,
            walletAddress,
          },
        });
      }

      if (payout.paid && xmtpService) {
        await xmtpService.sendDirectMessage({
          walletAddress,
          message:
            "Your PR was merged by AutoMaintainer. Bounties have been transferred!",
        });
      }
    }

    await projectStore.recordActivity({
      kind: "pull_request",
      message: merged
        ? `Merged PR #${webhook.pullRequestNumber}`
        : `Reviewed PR #${webhook.pullRequestNumber}`,
      metadata: {
        walletAddress,
        linkedIssueNumbers,
        payoutPaid: payout?.paid ?? false,
      },
    });

    return {
      walletAddress,
      linkedIssueNumbers,
      linkedBounty,
      review,
      validation,
      merged,
      payout,
      deferred: false,
    };
  },
});
