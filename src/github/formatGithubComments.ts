import type { IssueTriageResult } from "../openrouter/createIssueTriageService";
import type { PullRequestReviewResult } from "../openrouter/createPullRequestReviewService";
import type { PullRequestValidationResult } from "../sandbox/createPullRequestSandboxService";

export const formatIssueBountyComment = (triage: IssueTriageResult) =>
  [
    "🤖 **AutoMaintainer AI:** I have analyzed this issue.",
    `I am offering a **${triage.bountyUsdc} USDC** bounty.`,
    "To claim, include your EVM wallet address in your Pull Request description.",
    "",
    `Complexity: **${triage.complexity}**`,
    `Model: \`${triage.model}\``,
  ].join("\n");

export const formatMissingWalletComment = () =>
  [
    "⚠️ **AutoMaintainer AI:** I could not find an EVM wallet address in the PR description.",
    "Please add a valid `0x...` wallet address so the bounty can be paid after merge.",
  ].join("\n");

export const formatReviewFailureComment = (
  review: PullRequestReviewResult,
  validation: PullRequestValidationResult | null,
) =>
  [
    "❌ **AutoMaintainer AI:** This PR cannot be merged yet.",
    `Review summary: ${review.summary}`,
    review.riskFlags.length > 0
      ? `Risk flags: ${review.riskFlags.join(", ")}`
      : "Risk flags: none",
    validation
      ? `Sandbox result: ${validation.passed ? "passed" : "failed"}`
      : "Sandbox result: not executed",
    validation?.stderr ? `Errors:\n\n\`\`\`\n${validation.stderr}\n\`\`\`` : null,
  ]
    .filter(Boolean)
    .join("\n");

export const formatSandboxFailureComment = (
  validation: PullRequestValidationResult,
) =>
  [
    "❌ **AutoMaintainer AI:** The sandbox validation failed.",
    validation.failureReason
      ? `Reason: ${validation.failureReason}`
      : "Reason: tests or install step failed.",
    validation.stderr ? `Errors:\n\n\`\`\`\n${validation.stderr}\n\`\`\`` : null,
  ]
    .filter(Boolean)
    .join("\n");

export const formatBountyPaidComment = ({
  amountUsdc,
  txHash,
}: {
  amountUsdc: number;
  txHash: string;
}) =>
  `🎉 **Bounty Paid!** ${amountUsdc} USDC sent to your wallet. TX: \`${txHash}\``;

export const formatRateLimitComment = () =>
  [
    "⏳ **AutoMaintainer AI:** OpenRouter rate limited this request.",
    "I have deferred the review. Please retry once capacity recovers.",
  ].join("\n");

export const formatMissingSafetyChecksComment = (checks: string[]) =>
  [
    "⛔ **AutoMaintainer AI:** Automated merge is paused because required safety checks are unavailable.",
    `Missing checks: ${checks.join(", ")}.`,
    "Configure both AI review and sandbox validation before auto-merge or payout.",
  ].join("\n");
