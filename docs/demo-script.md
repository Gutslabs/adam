# Demo Script

## Goal

Show the repository, agent dashboard, and wallet story side-by-side in under 2 minutes.

## Sequence

1. Open the GitHub repo and the dashboard
2. Create or show a fresh issue
3. Trigger the issue webhook and show the bounty comment
4. Open a PR that includes:
   - `Fixes #<issue>`
   - a valid `0x...` wallet address
5. Show the PR review path:
   - deep review
   - E2B sandbox
   - merge
6. Show payout confirmation:
   - PR comment with tx hash
   - treasury / activity update
7. Show a paid `/api/v1/execute-task` call and point to the revenue update

## What to emphasize

- OWS policy is the safety rail
- x402 is the self-funding loop
- contributors can be humans or other agents
