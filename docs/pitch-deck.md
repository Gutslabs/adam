# AutoMaintainer Pitch Deck

## Slide 1: Title

- AutoMaintainer
- The autonomous maintainer for public repositories
- OWS Hackathon submission: agent spend governance + x402 monetization + machine-to-machine contribution economy

## Slide 2: The problem

- Open-source maintainers are overloaded, underfunded, and slow to reward useful contributions
- Review quality, payout discipline, and treasury safety usually live in disconnected systems
- Existing bots automate workflows, but they do not own capital or defend spending rules

## Slide 3: The product

- AutoMaintainer prices issues as soon as they are opened
- It validates PRs with both LLM review and sandbox execution
- It merges safe work and pays contributors from an OWS-backed treasury
- It sustains itself by selling paid API access through x402

## Slide 4: Why OWS matters

- Local wallet custody keeps keys out of app code and environment variables
- Policy gates are evaluated before spend, not after
- The wallet can be used by the agent runtime, CLI flows, and future agent APIs through one standard

## Slide 5: Track 1, Agent Spend Governance

- Bounty payout requests are denied if tests do not pass
- Single-spend cap: $50
- Daily spend cap: $200
- All payout decisions flow through the same policy rules

## Slide 6: Track 2, x402 monetization

- `/api/v1/execute-task` is pay-per-call
- Each paid request contributes revenue back into the project ledger
- The dashboard makes the business loop visible: issue cost, payout cost, and API revenue

## Slide 7: Track 3, machine-to-machine economy

- Humans or agents can claim bounties by shipping code
- The repository becomes a tiny autonomous economy:
  - issues become priced work
  - PRs become verified deliveries
  - wallet addresses become payout destinations

## Slide 8: Demo flow

1. Open a GitHub issue
2. AutoMaintainer posts a bounty comment
3. Open a PR with a wallet address
4. AutoMaintainer reviews, sandboxes, merges, and pays
5. The dashboard reflects the treasury and activity changes in real time

## Slide 9: Technical credibility

- Bun + Hono backend
- OpenRouter for low-cost triage and high-signal review
- E2B for isolated PR execution
- OWS + Viem for treasury control and payout execution
- Octokit for repository actions
- XMTP for contributor notifications
- Next.js 15 + AppKit/Wagmi dashboard

## Slide 10: Why this wins

- It shows OWS as real infrastructure, not just a storage primitive
- It proves autonomous agents can spend safely when policy is first-class
- It turns open-source maintenance from “manual and thankless” into “programmable and fundable”
