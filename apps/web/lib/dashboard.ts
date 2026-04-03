export type DashboardState = {
  ok: boolean;
  agent: {
    name: string;
    bio: string;
    mood: string;
  };
  config: {
    fixedBountyUsdc: number | null;
    storeDriver: string;
  };
  treasury: {
    configured: boolean;
    walletName: string;
    address: string | null;
    balanceEth: string | null;
    balanceUsdc: string | null;
    chain: string;
    routedRevenueUsd: number;
  };
  pnl: {
    revenueUsd: number;
    expenseUsd: number;
    netUsd: number;
  };
  payouts: {
    totalPayoutUsd: number;
    contributorsPaid: number;
    payoutCount: number;
  };
  activity: Array<{
    id: number;
    kind: string;
    message: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
};

const fallbackState: DashboardState = {
  ok: true,
  agent: {
    name: "Adam",
    bio: "Repository operator for bounty-backed GitHub workflows.",
    mood: "Waiting for the backend to come online",
  },
  config: {
    fixedBountyUsdc: null,
    storeDriver: "sqlite",
  },
  treasury: {
    configured: false,
    walletName: "automaintainer-agent",
    address: null,
    balanceEth: null,
    balanceUsdc: null,
    chain: "eip155:84532",
    routedRevenueUsd: 0,
  },
  pnl: {
    revenueUsd: 0,
    expenseUsd: 0,
    netUsd: 0,
  },
  payouts: {
    totalPayoutUsd: 0,
    contributorsPaid: 0,
    payoutCount: 0,
  },
  activity: [
    {
      id: 1,
      kind: "system",
      message: "Dashboard fallback mode: backend not reachable yet.",
      metadata: {},
      createdAt: new Date().toISOString(),
    },
  ],
};

export const getDashboardState = async (): Promise<DashboardState> => {
  const baseUrl = process.env.DASHBOARD_API_BASE_URL ?? "http://localhost:3000";

  try {
    const response = await fetch(`${baseUrl}/api/v1/dashboard/state`, {
      cache: "no-store",
    });

    if (!response.ok) {
      return fallbackState;
    }

    return (await response.json()) as DashboardState;
  } catch {
    return fallbackState;
  }
};
