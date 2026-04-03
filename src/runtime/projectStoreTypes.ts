export type ActivityEntry = {
  id: number;
  kind: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type IssueBounty = {
  issueNumber: number;
  complexity: "Low" | "Med" | "High";
  bountyUsdc: number;
  model: string;
  createdAt: string;
};

export type PnlSummary = {
  revenueUsd: number;
  expenseUsd: number;
  netUsd: number;
};

export type PayoutSummary = {
  totalPayoutUsd: number;
  contributorsPaid: number;
  payoutCount: number;
};

export type LedgerEntryInput = {
  amountUsd: number;
  source: string;
  reference: string;
  metadata?: Record<string, unknown>;
};

export type ProjectStoreDriver = "sqlite" | "supabase";

export type ProjectStore = {
  driver: ProjectStoreDriver;
  close(): void;
  recordActivity(input: {
    kind: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): Promise<ActivityEntry>;
  listActivity(limit?: number): Promise<ActivityEntry[]>;
  recordRevenue(input: LedgerEntryInput): Promise<void>;
  recordExpense(input: LedgerEntryInput): Promise<void>;
  recordTreasuryCredit(input: LedgerEntryInput): Promise<void>;
  getPnlSummary(): Promise<PnlSummary>;
  getPayoutSummary(): Promise<PayoutSummary>;
  getDailyExpenseTotal(dayIsoDate?: string): Promise<number>;
  getTreasuryCreditTotal(): Promise<number>;
  saveIssueBounty(input: Omit<IssueBounty, "createdAt">): Promise<IssueBounty>;
  getIssueBounty(issueNumber: number): Promise<IssueBounty | null>;
};

export type SupabaseStoreFilter = {
  column: string;
  operator: "eq" | "gte" | "lt";
  value: string | number;
};

export type SupabaseStoreOrderBy = {
  column: string;
  ascending?: boolean;
};

export type SupabaseStoreQueryClient = {
  insertSingle(
    table: string,
    row: Record<string, unknown>,
    columns: string,
  ): Promise<Record<string, unknown>>;
  upsertSingle(
    table: string,
    row: Record<string, unknown>,
    columns: string,
    onConflict: string,
  ): Promise<Record<string, unknown>>;
  selectMany(
    table: string,
    columns: string,
    options?: {
      filters?: SupabaseStoreFilter[];
      orderBy?: SupabaseStoreOrderBy;
      limit?: number;
    },
  ): Promise<Record<string, unknown>[]>;
  selectMaybeSingle(
    table: string,
    columns: string,
    options?: {
      filters?: SupabaseStoreFilter[];
      orderBy?: SupabaseStoreOrderBy;
    },
  ): Promise<Record<string, unknown> | null>;
};

export type ProjectStoreOptions = {
  driver?: ProjectStoreDriver;
  path?: string;
  supabaseUrl?: string;
  supabaseKey?: string;
  supabaseSchema?: string;
  supabaseClient?: SupabaseStoreQueryClient;
};
