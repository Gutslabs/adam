import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type {
  ActivityEntry,
  IssueBounty,
  PayoutSummary,
  PnlSummary,
  ProjectStore,
  SupabaseStoreFilter,
  SupabaseStoreQueryClient,
} from "./projectStoreTypes";

const toMetadata = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
};

const toNumber = (value: unknown) => {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string" && value.length > 0) {
    return Number(value);
  }

  return 0;
};

const applyFilters = (builder: any, filters: SupabaseStoreFilter[] = []) => {
  let next = builder;

  for (const filter of filters) {
    if (filter.operator === "eq") {
      next = next.eq(filter.column, filter.value);
      continue;
    }

    if (filter.operator === "gte") {
      next = next.gte(filter.column, filter.value);
      continue;
    }

    next = next.lt(filter.column, filter.value);
  }

  return next;
};

const createSupabaseQueryClient = ({
  url,
  key,
  schema = "public",
}: {
  url: string;
  key: string;
  schema?: string;
}): SupabaseStoreQueryClient => {
  const client = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    db: {
      schema,
    },
  }) as SupabaseClient;

  const throwIfError = (
    error: { message: string; details?: string | null; hint?: string | null } | null,
    table: string,
  ) => {
    if (!error) {
      return;
    }

    const extra = [error.details, error.hint].filter(Boolean).join(" | ");
    throw new Error(
      `supabase_store_${table}: ${error.message}${extra ? ` (${extra})` : ""}`,
    );
  };

  return {
    async insertSingle(table, row, columns) {
      const { data, error } = await client.from(table).insert(row).select(columns).single();
      throwIfError(error, table);
      return (data ?? {}) as Record<string, unknown>;
    },

    async upsertSingle(table, row, columns, onConflict) {
      const { data, error } = await client
        .from(table)
        .upsert(row, { onConflict })
        .select(columns)
        .single();
      throwIfError(error, table);
      return (data ?? {}) as Record<string, unknown>;
    },

    async selectMany(table, columns, options = {}) {
      let query = applyFilters(client.from(table).select(columns), options.filters);

      if (options.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? true,
        });
      }

      if (typeof options.limit === "number") {
        query = query.limit(options.limit);
      }

      const { data, error } = await query;
      throwIfError(error, table);
      return (data ?? []) as Record<string, unknown>[];
    },

    async selectMaybeSingle(table, columns, options = {}) {
      let query = applyFilters(client.from(table).select(columns), options.filters);

      if (options.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? true,
        });
      }

      const { data, error } = await query.maybeSingle();
      throwIfError(error, table);
      return (data as Record<string, unknown> | null) ?? null;
    },
  };
};

const toActivityEntry = (row: Record<string, unknown>): ActivityEntry => ({
  id: toNumber(row.id),
  kind: String(row.kind ?? ""),
  message: String(row.message ?? ""),
  metadata: toMetadata(row.metadata),
  createdAt: String(row.created_at ?? new Date().toISOString()),
});

const toIssueBounty = (row: Record<string, unknown>): IssueBounty => ({
  issueNumber: toNumber(row.issue_number),
  complexity: String(row.complexity ?? "Low") as IssueBounty["complexity"],
  bountyUsdc: toNumber(row.bounty_usdc),
  model: String(row.model ?? ""),
  createdAt: String(row.created_at ?? new Date().toISOString()),
});

const toDayRange = (dayIsoDate: string) => {
  const start = new Date(`${dayIsoDate}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 1);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
};

export const createSupabaseProjectStore = ({
  url,
  key,
  schema,
  client,
}: {
  url?: string;
  key?: string;
  schema?: string;
  client?: SupabaseStoreQueryClient;
} = {}): ProjectStore => {
  const queryClient =
    client ??
    (url && key
      ? createSupabaseQueryClient({
          url,
          key,
          schema,
        })
      : null);

  if (!queryClient) {
    throw new Error("supabase_project_store_requires_url_and_key");
  }

  return {
    driver: "supabase",

    close() {},

    async recordActivity({ kind, message, metadata = {} }) {
      const createdAt = new Date().toISOString();
      const row = await queryClient.insertSingle(
        "activity_events",
        {
          kind,
          message,
          metadata,
          created_at: createdAt,
        },
        "id, kind, message, metadata, created_at",
      );

      return toActivityEntry(row);
    },

    async listActivity(limit = 12) {
      const rows = await queryClient.selectMany(
        "activity_events",
        "id, kind, message, metadata, created_at",
        {
          orderBy: {
            column: "id",
            ascending: false,
          },
          limit,
        },
      );

      return rows.map(toActivityEntry);
    },

    async recordRevenue({ amountUsd, source, reference, metadata = {} }) {
      await queryClient.insertSingle(
        "ledger_entries",
        {
          direction: "revenue",
          amount_usd: amountUsd,
          source,
          reference,
          metadata,
          created_at: new Date().toISOString(),
        },
        "id",
      );
    },

    async recordExpense({ amountUsd, source, reference, metadata = {} }) {
      await queryClient.insertSingle(
        "ledger_entries",
        {
          direction: "expense",
          amount_usd: amountUsd,
          source,
          reference,
          metadata,
          created_at: new Date().toISOString(),
        },
        "id",
      );
    },

    async recordTreasuryCredit({ amountUsd, source, reference, metadata = {} }) {
      await queryClient.insertSingle(
        "treasury_credits",
        {
          amount_usd: amountUsd,
          source,
          reference,
          metadata,
          created_at: new Date().toISOString(),
        },
        "id",
      );
    },

    async getPnlSummary() {
      const row =
        (await queryClient.selectMaybeSingle(
          "project_store_pnl_summary",
          "revenue_usd, expense_usd, net_usd",
        )) ?? {};

      return {
        revenueUsd: toNumber(row.revenue_usd),
        expenseUsd: toNumber(row.expense_usd),
        netUsd: toNumber(row.net_usd),
      } satisfies PnlSummary;
    },

    async getPayoutSummary() {
      const row =
        (await queryClient.selectMaybeSingle(
          "project_store_payout_summary",
          "total_payout_usd, contributors_paid, payout_count",
        )) ?? {};

      return {
        totalPayoutUsd: toNumber(row.total_payout_usd),
        contributorsPaid: toNumber(row.contributors_paid),
        payoutCount: toNumber(row.payout_count),
      } satisfies PayoutSummary;
    },

    async getDailyExpenseTotal(dayIsoDate = new Date().toISOString().slice(0, 10)) {
      const range = toDayRange(dayIsoDate);
      const rows = await queryClient.selectMany(
        "ledger_entries",
        "amount_usd",
        {
          filters: [
            {
              column: "direction",
              operator: "eq",
              value: "expense",
            },
            {
              column: "created_at",
              operator: "gte",
              value: range.start,
            },
            {
              column: "created_at",
              operator: "lt",
              value: range.end,
            },
          ],
        },
      );

      return rows.reduce((total, row) => total + toNumber(row.amount_usd), 0);
    },

    async getTreasuryCreditTotal() {
      const row =
        (await queryClient.selectMaybeSingle(
          "project_store_treasury_credit_summary",
          "credited_usd",
        )) ?? {};

      return toNumber(row.credited_usd);
    },

    async saveIssueBounty({ issueNumber, complexity, bountyUsdc, model }) {
      const createdAt = new Date().toISOString();
      const row = await queryClient.upsertSingle(
        "issue_bounties",
        {
          issue_number: issueNumber,
          complexity,
          bounty_usdc: bountyUsdc,
          model,
          created_at: createdAt,
        },
        "issue_number, complexity, bounty_usdc, model, created_at",
        "issue_number",
      );

      return toIssueBounty(row);
    },

    async getIssueBounty(issueNumber) {
      const row = await queryClient.selectMaybeSingle(
        "issue_bounties",
        "issue_number, complexity, bounty_usdc, model, created_at",
        {
          filters: [
            {
              column: "issue_number",
              operator: "eq",
              value: issueNumber,
            },
          ],
        },
      );

      return row ? toIssueBounty(row) : null;
    },
  };
};
