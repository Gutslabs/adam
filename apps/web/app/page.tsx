import { SponsorAgentButton } from "@/components/sponsor-agent-button";
import { Panel } from "@/components/ui/panel";
import { getDashboardState, type DashboardState } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const truncateMiddle = (value: string, start = 8, end = 6) => {
  if (value.length <= start + end + 3) {
    return value;
  }

  return `${value.slice(0, start)}...${value.slice(-end)}`;
};

const getStringMetadata = (
  entry: DashboardState["activity"][number],
  key: string,
) => {
  const value = entry.metadata[key];
  return typeof value === "string" && value.length > 0 ? value : null;
};

const getNumberMetadata = (
  entry: DashboardState["activity"][number],
  key: string,
) => {
  const value = entry.metadata[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const getActivityMetaSummary = (entry: DashboardState["activity"][number]) => {
  const details: string[] = [];
  const amountUsdc = getNumberMetadata(entry, "amountUsdc");
  const walletAddress = getStringMetadata(entry, "walletAddress");
  const path = getStringMetadata(entry, "path");

  if (amountUsdc !== null) {
    details.push(`${amountUsdc} USDC`);
  }

  if (walletAddress) {
    details.push(`wallet ${truncateMiddle(walletAddress)}`);
  }

  if (path) {
    details.push(path);
  }

  return details.length > 0 ? details.join(" / ") : null;
};

const formatEventTime = (value: string) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const formatEthBalance = (value: string | null) => {
  if (!value) {
    return "--";
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return value;
  }

  if (numericValue >= 1) {
    return numericValue.toFixed(3);
  }

  if (numericValue >= 0.1) {
    return numericValue.toFixed(4);
  }

  if (numericValue >= 0.01) {
    return numericValue.toFixed(5);
  }

  return numericValue.toFixed(6);
};

const formatExactEthBalance = (value: string | null) => {
  if (!value) {
    return null;
  }

  const [integerPart, decimalPart = ""] = value.split(".");

  if (decimalPart.length <= 8) {
    return value;
  }

  return `${integerPart}.${decimalPart.slice(0, 8)}`;
};

const formatEthDisplay = (value: string | null) => {
  if (!value) {
    return "--";
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return value;
  }

  return `${numericValue.toFixed(3)}E`;
};

const formatUsdcBalance = (value: string | null) => {
  if (!value) {
    return "--";
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return value;
  }

  return numericValue.toFixed(2);
};

const getExplorerBaseUrl = (chain: string) => {
  if (chain === "eip155:84532") {
    return "https://sepolia.basescan.org";
  }

  if (chain === "eip155:8453") {
    return "https://basescan.org";
  }

  return null;
};

export default async function Page() {
  const state = await getDashboardState();
  const githubOwner = process.env.GITHUB_OWNER ?? "Gutslabs";
  const githubRepo = process.env.GITHUB_REPO ?? "adam";
  const fixedBounty = state.config.fixedBountyUsdc;
  const repoLabel = `${githubOwner} / ${githubRepo}`;
  const mainRepoUrl = `https://github.com/${githubOwner}/adam`;
  const testRepoUrl = `https://github.com/${githubOwner}/adam-test`;
  const latestActivity = state.activity[0] ?? null;
  const walletPreview = state.treasury.address
    ? truncateMiddle(state.treasury.address, 12, 8)
    : "Not configured";
  const treasuryBalance = formatEthBalance(state.treasury.balanceEth);
  const exactTreasuryBalance = formatExactEthBalance(state.treasury.balanceEth);
  const treasuryEthDisplay = formatEthDisplay(state.treasury.balanceEth);
  const treasuryUsdcDisplay = formatUsdcBalance(state.treasury.balanceUsdc);
  const explorerBaseUrl = getExplorerBaseUrl(state.treasury.chain);

  return (
    <main className="min-h-screen bg-[color:var(--black)] text-[color:var(--text-primary)]">
      <section className="mx-auto flex w-full max-w-[1180px] flex-col px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <header className="grid gap-4 border-b border-[color:var(--border)] pb-6 sm:gap-6 sm:pb-8 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.55fr)]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <p className="ui-label">{repoLabel}</p>
              <span className="ui-data inline-flex min-h-9 items-center rounded-full border border-[color:var(--border-visible)] px-3 text-xs text-[color:var(--text-display)]">
                {state.treasury.configured ? "online" : "offline"}
              </span>
            </div>
            <h1 className="mt-4 text-[clamp(2.35rem,9vw,4.85rem)] leading-[0.94] tracking-[-0.05em] text-[color:var(--text-display)]">
              Adam
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-7 text-[color:var(--text-secondary)] sm:text-base">
              GitHub issue pricing, sandbox review, treasury tracking, and Base
              Sepolia payouts in one operational view.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {[
                { href: mainRepoUrl, label: "Main repo" },
                { href: testRepoUrl, label: "Test repo" },
              ].map((link) => (
                <a
                  className="ui-data inline-flex min-h-10 items-center rounded-full border border-[color:var(--border-visible)] px-4 text-xs text-[color:var(--text-display)] transition-colors hover:border-[color:var(--text-display)]"
                  href={link.href}
                  key={link.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <Panel className="h-full">
            <p className="ui-label">Live state</p>
            <dl className="mt-4 grid gap-4">
              <div className="flex items-start justify-between gap-4">
                <dt className="ui-label">Repo</dt>
                <dd className="text-right text-sm leading-6 text-[color:var(--text-display)]">
                  {repoLabel}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="ui-label">Events</dt>
                <dd className="ui-data text-sm text-[color:var(--text-display)]">
                  {state.activity.length}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="ui-label">Latest</dt>
                <dd className="max-w-[16rem] text-right text-sm leading-6 text-[color:var(--text-display)]">
                  {latestActivity ? latestActivity.message : "Waiting for repo events"}
                </dd>
              </div>
            </dl>
          </Panel>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Panel>
            <p className="ui-label">Treasury</p>
            <div className="mt-4 space-y-3">
              <div className="flex items-end gap-2">
                <span className="ui-data max-w-full text-[clamp(2rem,6vw,3.2rem)] leading-none tracking-[-0.06em] text-[color:var(--text-display)]">
                  {treasuryEthDisplay}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="ui-label">ETH</span>
                <span className="ui-data text-[color:var(--text-display)]">
                  {treasuryBalance}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="ui-label">USDC</span>
                <span className="ui-data text-[color:var(--text-display)]">
                  {treasuryUsdcDisplay}
                </span>
              </div>
            </div>
            {exactTreasuryBalance ? (
              <p className="ui-data mt-3 text-xs leading-5 text-[color:var(--text-secondary)]">
                Exact {exactTreasuryBalance}
              </p>
            ) : null}
            <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
              Chain {state.treasury.chain}
            </p>
          </Panel>

          <Panel>
            <p className="ui-label">Total payout</p>
            <dl className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <dt className="ui-label">Paid</dt>
                <dd className="ui-data text-sm text-[color:var(--text-display)]">
                  {money.format(state.payouts.totalPayoutUsd)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="ui-label">People</dt>
                <dd className="ui-data text-sm text-[color:var(--text-display)]">
                  {state.payouts.contributorsPaid}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="ui-label">Transfers</dt>
                <dd className="ui-data text-sm text-[color:var(--text-display)]">
                  {state.payouts.payoutCount}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel>
            <p className="ui-label">Wallet</p>
            <p className="ui-data mt-4 text-sm leading-6 text-[color:var(--text-display)]">
              {walletPreview}
            </p>
            <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
              Treasury address for testnet funding and contributor payouts.
            </p>
          </Panel>

          <Panel>
            <p className="ui-label">Bounty mode</p>
            <p className="ui-data mt-4 text-2xl text-[color:var(--text-display)]">
              {fixedBounty !== null ? `${fixedBounty} USDC` : "AI priced"}
            </p>
            <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
              {fixedBounty !== null
                ? "Fixed payout override is enabled for demo and testing."
                : "Issue bounty amount follows the AI pricing result."}
            </p>
          </Panel>
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <Panel>
            <div className="flex flex-col gap-2 border-b border-[color:var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="ui-label">Recent activity</p>
                <h2 className="mt-2 text-[1.5rem] tracking-[-0.03em] text-[color:var(--text-display)]">
                  Repo and treasury events
                </h2>
              </div>
              <p className="ui-label">Live log</p>
            </div>

            <div className="mt-2 divide-y divide-[color:var(--border)]">
              {state.activity.map((entry) => (
                <article className="py-4" key={entry.id}>
                  <div className="flex flex-wrap items-center gap-3">
                    <time className="ui-data text-sm text-[color:var(--text-secondary)]">
                      {formatEventTime(entry.createdAt)}
                    </time>
                    <p className="ui-label">{entry.kind}</p>
                  </div>
                  <div className="mt-3 space-y-2">
                    <p className="text-[15px] leading-7 text-[color:var(--text-display)] sm:text-base">
                      {entry.message}
                    </p>
                    {getActivityMetaSummary(entry) ? (
                      <p className="ui-data text-xs leading-5 text-[color:var(--text-secondary)]">
                        {getActivityMetaSummary(entry)}
                      </p>
                    ) : null}
                    {getStringMetadata(entry, "txHash") && explorerBaseUrl ? (
                      <a
                        className="ui-data inline-flex min-h-11 items-center text-xs leading-5 text-[color:var(--interactive)] underline-offset-4 hover:underline"
                        href={`${explorerBaseUrl}/tx/${getStringMetadata(entry, "txHash")}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        View transaction
                      </a>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </Panel>

          <div className="grid gap-6">
            <Panel>
              <p className="ui-label">About Adam</p>
              <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
                Adam uses an Open Wallet Standard treasury to hold funds, pays
                contributors onchain after safe merges, prices issues with
                OpenRouter, validates pull requests in an E2B sandbox, and can
                route paid API revenue through x402.
              </p>
            </Panel>

            <Panel>
              <p className="ui-label">Fund treasury</p>
              <p className="mt-4 text-sm leading-6 text-[color:var(--text-secondary)]">
                Send Base Sepolia test funds to the wallet used for bounty payouts.
              </p>
              <p className="ui-data mt-4 break-all text-xs leading-5 text-[color:var(--text-secondary)]">
                {state.treasury.address ?? "Treasury wallet not initialized yet"}
              </p>
              <div className="mt-5">
                <SponsorAgentButton address={state.treasury.address} />
              </div>
            </Panel>

            <Panel>
              <p className="ui-label">How Adam works</p>
              <div className="mt-4 space-y-4">
                {[
                  `New issues in ${repoLabel} get priced before anyone submits work.`,
                  "Pull requests need both a linked issue and an EVM wallet in the PR body.",
                  "Safe PRs pass sandbox validation, merge, and pay out from the treasury.",
                ].map((item) => (
                  <p className="text-sm leading-6 text-[color:var(--text-secondary)]" key={item}>
                    {item}
                  </p>
                ))}
              </div>
            </Panel>
          </div>
        </section>
      </section>
    </main>
  );
}
