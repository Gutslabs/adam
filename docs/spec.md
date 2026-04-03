


Here is the complete, fully updated, and highly detailed `spec.md` optimized for a 2026 hackathon standard. It uses the modern, blazing-fast tech stack (Bun, Hono, ElizaOS, OpenRouter) and is structured as a zero-to-finish roadmap. 

You can copy this directly into your GitHub repository's root folder.

***

# `spec.md` - AutoMaintainer (Autonomous Open-Source Manager)

## 📌 Project Overview
**Project Name:** AutoMaintainer (or RepoSustain.AI)
**Tagline:** The first Web3-native AI agent that owns a GitHub repository, manages its own budget via OWS, prices issues dynamically, tests PRs, and pays contributors autonomously.
**Description:** AutoMaintainer solves the open-source funding crisis. By equipping an AI agent with an Open Wallet Standard (OWS) wallet and a Policy Engine, the agent acts as an autonomous maintainer. It evaluates GitHub issues using OpenRouter, assigns a USDC bounty based on complexity, verifies submitted Pull Requests (PRs) via an E2B cloud sandbox, and automatically releases funds to the contributor's wallet upon merging. It sustains itself by offering its managed code as a service via an x402 Pay-Per-Call API.

### 🎯 Targeted Hackathon Tracks (Open Wallet Standard)
1. **Agent Spend Governance:** Using OWS Policy Engine to prevent the AI from overspending or paying for failing code.
2. **Pay-Per-Call Services (x402):** The agent sells API access to its hosted repo to fund its own OpenRouter LLM costs and developer bounties.
3. **Multi-Agent Systems:** Human developers OR other AI Agents can claim bounties posted by AutoMaintainer, creating an autonomous M2M (Machine-to-Machine) economy.

---

## 🛠 2026 Modern Tech Stack & Dependencies

### 1. Agent Runtime & Backend
*   **Runtime:** [Bun](https://bun.sh/) (Native TypeScript, blazing fast execution, replaces Node.js).
*   **Web Framework:** [Hono](https://hono.dev/) (Lightweight, edge-ready, handles GitHub Webhooks with zero latency).
*   **Agent Framework:** [ElizaOS](https://github.com/elizaOS/eliza) (The definitive 2026 standard for crypto-native, autonomous multi-agent systems).
*   **LLM Provider:** [OpenRouter](https://openrouter.ai/) (Dynamic model routing based on agent's budget. e.g., Uses *Claude 3.5 Sonnet* for complex code reviews and *Llama-3/8B* for basic webhook parsing to save OWS funds).

### 2. Web3, OWS & Monetization (Hackathon Core)
*   **Agent Wallet:** [Open Wallet Standard (OWS)](https://hackathon.openwallet.sh/) (The agent's on-chain treasury).
*   **Smart Interactions:** [Viem](https://viem.sh/) (Type-safe EVM interactions for wallet operations).
*   **Budget Governance:** OWS Policy Engine (Smart constraints: Max $50 per PR, daily budget limits).
*   **Micro-payments (x402):** L402 / x402 protocol implementation via Hono middleware to monetize the agent's API.
*   **Messaging:** [XMTP SDK](https://xmtp.org/) (Web3 native messaging to notify contributors about successful payouts).

### 3. GitHub & Code Execution
*   **GitHub API:** [Octokit](https://github.com/octokit/rest.js) & GitHub Webhooks.
*   **Autonomous Sandbox:** [E2B (e2b.dev)](https://e2b.dev/) (Secure, ephemeral cloud environments for the AI to run `npm test` on untrusted PR code).

### 4. Frontend / Demo Dashboard
*   **Framework:** Next.js 15 (App Router).
*   **Styling & UI:** Tailwind CSS, [shadcn/ui](https://ui.shadcn.com/), and [Magic UI](https://magicui.design/) (For high-conversion, hackathon-winning animations).
*   **Web3 Connection:** Wagmi v2 + AppKit (WalletConnect) for humans to donate to the agent's treasury. (privy works too)

---

## 🗺️ Zero-to-Finish Roadmap & Implementation Checklist

Check off `[x]` as you complete each step.

### Phase 0: Project Setup & Scaffolding
- [x] Establish public-repo safety guardrails: no secrets, env files, keys, tokens, or internal-only information may be committed or pushed.
- [x] Establish smoke regression gating: before moving to the next step, run smoke regression tests and verify the current slice still works.
- [x] Install Bun (`curl -fsSL https://bun.sh/install | bash`).
- [x] Initialize project scaffold (`package.json`, `tsconfig.json`, Bun scripts).
- [x] Install base dependencies: `bun add hono elizaos viem octokit dotenv`.
- [x] Create local `.env` file outside version control and keep only `.env.example` in the public repo.
- [x] Create a dummy open-source GitHub repository (e.g., `dummy-math-lib-2026`).
- [x] Setup Hono server (`src/index.ts`) to listen to incoming HTTP requests.
- [x] Expose local Hono server via Ngrok (`ngrok http 3000`) for GitHub webhooks.

### Phase 1: AI Agent Identity & OWS Wallet Setup
- [x] Integrate OWS SDK into the project.
- [x] Generate an OWS Wallet for the AutoMaintainer Agent via ElizaOS plugin/OWS SDK.
- [x] Fund the Agent's wallet with testnet tokens (Base Sepolia or Arbitrum Sepolia USDC).
- [x] **Configure OWS Policy Engine:** Write the `policy.json` rules.
    - [x] Rule 1: Max spend per single transaction = $50.
    - [x] Rule 2: Max daily spend = $200.
    - [x] Rule 3: Execution blocked unless a signed `tests_passed` boolean is true.
- [x] Write a Viem script to fetch the Agent's wallet balance and log it on server startup.

### Phase 2: Webhooks, OpenRouter & Autonomous Issue Valuation
- [x] Configure GitHub Webhooks to send `issues.opened` events to your Hono endpoint `/api/webhooks/github`.
- [x] Write webhook handler to extract the Issue Title and Body.
- [x] **OpenRouter Integration:** Use a cheap/fast model (e.g., Llama-3) via OpenRouter for initial triage.
    * *Prompt:* "Analyze this GitHub issue. Estimate complexity (Low/Med/High) and assign a USDC bounty between 5 and 50. Return ONLY JSON: `{"complexity": "...", "bounty_usdc": 20}`."
- [x] Parse the LLM's JSON response.
- [x] Use Octokit to post a comment on the GitHub issue:
    * *"🤖 **AutoMaintainer AI:** I have analyzed this issue. I am offering a **20 USDC** bounty. To claim, include your EVM wallet address in your Pull Request description."*

### Phase 3: PR Submission, E2B Sandbox & Code Review
- [x] Listen for `pull_request.opened` and `pull_request.synchronize` events on the Hono webhook.
- [x] Extract the code changes (diff) and the contributor's EVM wallet address via regex from the PR description.
- [x] **Deep Review:** Call OpenRouter using a high-tier model (*Claude 3.5 Sonnet*) to review the PR for malicious code or backdoors.
- [x] **E2B Sandbox Execution:**
    - [x] Spin up an ephemeral E2B sandbox.
    - [x] Clone the repo with the PR branch inside the sandbox.
    - [x] Run `bun install` and `bun test`.
    - [x] Capture the stdout/stderr output.
- [x] If tests fail or code is malicious: Use Octokit to comment on the PR detailing the errors (using LLM to explain the error).
- [x] If tests pass & safe: Agent uses Octokit to trigger the "Merge Pull Request" API.

### Phase 4: Autonomous Payouts (OWS & XMTP)
- [x] Trigger payout module immediately after a successful PR merge.
- [x] Pass the requested transaction to the **OWS Policy Engine** for validation.
- [x] If Policy Engine approves, execute the transaction sending USDC from Agent's OWS Wallet to the contributor's wallet using Viem.
- [x] Await transaction confirmation and retrieve the TX Hash.
- [x] Use Octokit to comment on the PR:
    * *"🎉 **Bounty Paid!** 20 USDC sent to your wallet. TX: `0x...`"*
- [x] **XMTP Integration:** Send a direct Web3 message to the contributor's address via XMTP: *"Your PR was merged by AutoMaintainer. Bounties have been transferred!"*

### Phase 5: Monetization (x402 Pay-Per-Call API)
*Crucial to show how the agent sustains its OpenRouter & Bounty costs.*
- [x] Build an API endpoint on Hono (e.g., `/api/v1/execute-task`) representing the library's hosted service.
- [x] Implement an **x402 / L402 protocol middleware** on Hono.
- [x] Require an x402 payment header ($0.01 per call) to access the endpoint.
- [x] Route the received micro-payments directly back into the Agent's OWS Treasury.
- [x] Create a local database/log tracking P&L (Profit & Loss): *Spent $20 on PR -> Earned $25 from 2500 API calls.*

### Phase 6: Frontend Dashboard (Next.js 15 Demo)
- [x] Initialize Next.js 15 App Router project.
- [x] Setup shadcn/ui and Magic UI for a futuristic, dark-mode terminal aesthetic.
- [x] **Dashboard Components:**
    - [x] **Agent Identity:** Avatar, Name, and current "Mood/Status" (e.g., *Analyzing PRs...*).
    - [x] **Live Treasury:** Real-time balance of the OWS Wallet.
    - [x] **Activity Feed:** A scrolling terminal-like feed of Agent's actions (e.g., *[10:00:01] Priced Issue #4 at 15 USDC*, *[11:30:12] Received x402 payment: +$0.01*).
- [x] Add a "Sponsor Agent" button using Wagmi/AppKit for humans to deposit USDC into the agent's OWS wallet.
- [x] use /adapt /arrange UI skills
- [x] use /frontend Design /bolder UI skills

### Phase 7: Hackathon Polish & Pitch Prep
- [x] **End-to-End Test:** Open a dummy issue -> AI prices it -> Send dummy PR -> AI tests it via E2B -> AI merges -> AI pays via OWS.
- [x] Handle Edge Cases: Missing wallet address in PR, E2B timeout, OpenRouter rate limits.
- [x] Write a high-quality `README.md` containing architecture diagrams.
- [x] Prepare pitch deck emphasizing the Tracks:
    * *How OWS Policy Engine acts as the safety net.*
    * *How x402 makes the agent financially independent.*
    * *The vision of Machine-to-Machine open-source economies.*

---
🚀 **Built for Open Wallet Standard Hackathon** | Let's win this!
