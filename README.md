# Adam

Adam is an autonomous maintainer for bounty-backed open source work.

It watches GitHub issues and pull requests, prices work with OpenRouter, validates incoming PRs in an E2B sandbox, merges only when the required safety checks pass, and pays contributors from an Open Wallet Standard treasury on Base Sepolia.

This repo is the full product:

- Bun + Hono backend
- OWS treasury and payout flow
- OpenRouter issue pricing and PR review
- E2B sandbox validation
- x402-style paid API flow
- Supabase-backed activity and payout history
- Next.js dashboard for treasury, payouts, and live activity

## Why Adam exists

Most open source repos have three recurring problems:

1. Important issues sit unpriced.
2. Maintainer review does not scale.
3. Even when work is merged, payment and treasury tracking are messy.

Adam turns that into an operating loop:

1. Price the issue.
2. Review the work.
3. Test the code.
4. Merge safely.
5. Pay automatically.
6. Track treasury inflows and outflows in one place.

## What Adam does

Adam handles four jobs.

### 1. Issue pricing

When a GitHub issue is opened, Adam sends the title and body to OpenRouter and gets back:

- complexity
- bounty amount
- model metadata

That result is saved in the project store and posted back to GitHub as a bounty comment.

### 2. Pull request review

When a contributor opens or updates a PR, Adam:

- extracts the linked issue number
- extracts the contributor wallet address from the PR body
- fetches the diff from GitHub
- runs AI review on the diff
- runs sandbox validation in E2B

If either required safety check is missing or fails, Adam blocks the merge and comments on the PR.

### 3. Autonomous payout

If the PR is safe, passes sandbox validation, and is merged, Adam:

- looks up the linked issue bounty
- checks payout policy rules
- transfers test USDC from the treasury
- records the expense
- comments on the PR with the transaction hash
- optionally sends an XMTP message to the contributor

### 4. Treasury and monetization

Adam also exposes a paid API route. A verified x402-style payment proof is required before the task runs. Revenue from those requests is routed into the treasury ledger so the system can account for both:

- money going out to contributors
- money coming in from paid usage

## Architecture

1. GitHub sends a webhook to the Hono server.
2. Hono verifies the GitHub signature before doing any work.
3. Adam routes the event into one of two workflows:
   issue pricing or pull request review.
4. For issues, Adam calls OpenRouter, stores the bounty, and comments on the issue.
5. For pull requests, Adam loads the linked bounty, fetches the diff, runs AI review, and runs E2B validation.
6. Only if both review and sandbox validation succeed does Adam allow merge.
7. After merge, Adam checks OWS payout policy and sends USDC through the treasury wallet.
8. Every important event is written to the project store.
9. The Next.js dashboard reads backend state and shows treasury balances, payouts, and live activity.
10. Paid API calls use verified x402-style proof headers and are recorded as treasury revenue.

In practice, the system is organized like this:

- `src/app.ts` exposes the HTTP surface and orchestrates routes.
- `src/github/*` handles webhook parsing, PR logic, comments, and merge actions.
- `src/openrouter/*` handles issue pricing and PR review prompts.
- `src/sandbox/*` handles E2B execution.
- `src/ows/*` handles treasury state and policy checks.
- `src/payout/*` handles USDC transfers.
- `src/runtime/*` handles persistence through sqlite or Supabase.
- `apps/web/*` renders the dashboard.

## Security model

Adam is intentionally conservative.

### GitHub webhook security

- GitHub webhook payloads must pass `x-hub-signature-256` verification.
- Repo mismatch events are ignored.

### Merge safety

- A contributor wallet must exist in the PR body.
- AI review must be available and return `safe: true`.
- Sandbox validation must be available and return `passed: true`.
- If those checks are missing, Adam will not auto-merge.

### Payout safety

- Payouts run only after merge.
- Payouts require a linked issue bounty.
- OWS policy rules gate spend.
- Policy includes max single spend, max daily spend, and tests-passed enforcement.

### Paid API safety

- The paid endpoint no longer trusts a raw payment header alone.
- Requests need a signed x402-style proof with a timestamp.
- Invalid or expired payment proofs are rejected.

### Data safety

- Local secrets stay in `.env.local`, which is gitignored.
- Supabase storage is used server-side.
- Public anon access does not have insert access to protected tables.

## Current stack

- Runtime: Bun
- API server: Hono
- GitHub integration: Octokit + webhooks
- LLM routing: OpenRouter
- Sandbox: E2B
- Wallet and treasury: Open Wallet Standard + Viem
- Messaging: XMTP
- Database: sqlite for local fallback, Supabase for persistent live state
- Frontend: Next.js 15

## Repositories used in the demo

- Main repo: [Gutslabs/adam](https://github.com/Gutslabs/adam)
- Test repo: [Gutslabs/adam-test](https://github.com/Gutslabs/adam-test)

The live demo flow is meant to run on the test repo so Adam does not auto-merge into the main repo during public testing.

## Demo flow

This is the shortest way to understand the product:

1. Open an issue in the target repo.
2. Adam prices it and comments with the bounty.
3. Submit a PR that includes:
   `Fixes #<issue>`
   `Wallet: 0x...`
4. Adam reviews the diff.
5. Adam runs sandbox validation.
6. If safe, Adam merges the PR.
7. Adam pays the contributor from the treasury.
8. The dashboard shows the payout and treasury update.

## Example PR body

```text
Fixes #12
Wallet: 0x1234567890abcdef1234567890abcdef12345678
```

## Dashboard

The dashboard shows the operational state of the system:

- treasury ETH balance
- treasury USDC balance
- total payouts for the repo
- number of contributors paid
- live activity feed
- latest payout transaction link

The dashboard does not talk directly to GitHub or the wallet. It reads backend state from the API.

## Project structure

```text
.
├── apps/web                    # Next.js dashboard
├── docs                        # spec, memory, setup notes
├── scripts                     # wallet, webhook, tunnel, backfill helpers
├── src
│   ├── github                  # webhook parsing, review workflow, GitHub API
│   ├── openrouter              # issue pricing and PR review
│   ├── ows                     # treasury snapshot and spend policy
│   ├── payout                  # USDC transfer executor
│   ├── runtime                 # sqlite / Supabase store
│   ├── sandbox                 # E2B validation
│   └── x402                    # paid API verification
├── supabase/migrations         # live persistence schema
└── test/smoke                  # smoke regression coverage
```

## Local development

Install dependencies:

```bash
bun install
```

Run the backend:

```bash
bun run start
```

Run the frontend:

```bash
PORT=3001 bun run dev:web
```

Open a public tunnel for GitHub webhooks:

```bash
bun run ngrok
```

Set the webhook URL after ngrok gives you a public domain:

```bash
bun run webhook:setup https://YOUR-NGROK-URL.ngrok-free.dev
```

## Environment

Use [`.env.example`](./.env.example) as the public template.

The most important variables are:

- `GITHUB_OWNER`
- `GITHUB_REPO`
- `GITHUB_PAT`
- `GITHUB_WEBHOOK_SECRET`
- `OPENROUTER_API_KEY`
- `OPENROUTER_MODEL`
- `OPENROUTER_REVIEW_MODEL`
- `E2B_API_KEY`
- `RPC_URL`
- `USDC_CONTRACT_ADDRESS`
- `OWS_PASSPHRASE`
- `X402_VERIFICATION_SECRET`
- `PROJECT_STORE_DRIVER`
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SECRET_KEY`

## Supabase persistence

Adam supports two store modes:

- `sqlite` for simple local fallback
- `supabase` for persistent live deployment

Supabase setup notes live here:

- [`docs/supabase-setup.md`](./docs/supabase-setup.md)

Backfill command:

```bash
bun run store:backfill:supabase
```

## Tests

Smoke regression is the gate for this repo.

Run:

```bash
bun run check
bun run check:web
bun run test:smoke
```

Coverage includes:

- webhook signature handling
- issue pricing
- PR review and merge flow
- payout flow
- x402 verification
- sandbox bootstrap
- rate limit behavior
- missing wallet handling
- missing safety-check handling
- Supabase store adapter behavior
Built for the Open Wallet Standard Hackathon.
