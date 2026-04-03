import { describe, expect, it } from "bun:test";

import {
  createProjectStore,
  type SupabaseStoreQueryClient,
} from "../../src/runtime/createProjectStore";

class FakeSupabaseQueryClient implements SupabaseStoreQueryClient {
  private nextId = 1;

  private readonly tables: Record<string, Array<Record<string, unknown>>> = {
    activity_events: [],
    ledger_entries: [],
    issue_bounties: [],
    treasury_credits: [],
  };

  async insertSingle(
    table: string,
    row: Record<string, unknown>,
    columns: string,
  ) {
    const entry = {
      ...row,
      id: row.id ?? this.nextId++,
    };
    this.tables[table]?.push(entry);
    return this.pickColumns(entry, columns);
  }

  async upsertSingle(
    table: string,
    row: Record<string, unknown>,
    columns: string,
    onConflict: string,
  ) {
    const rows = this.tables[table] ?? [];
    const existingIndex = rows.findIndex(
      (candidate) => candidate[onConflict] === row[onConflict],
    );
    const nextRow = {
      ...(existingIndex >= 0 ? rows[existingIndex] : {}),
      ...row,
    };

    if (existingIndex >= 0) {
      rows.splice(existingIndex, 1, nextRow);
    } else {
      rows.push(nextRow);
    }

    return this.pickColumns(nextRow, columns);
  }

  async selectMany(
    table: string,
    columns: string,
    options: {
      filters?: Array<{
        column: string;
        operator: "eq" | "gte" | "lt";
        value: string | number;
      }>;
      orderBy?: {
        column: string;
        ascending?: boolean;
      };
      limit?: number;
    } = {},
  ) {
    const rows = this.applyOptions(this.resolveTableRows(table), options);
    return rows.map((row) => this.pickColumns(row, columns));
  }

  async selectMaybeSingle(
    table: string,
    columns: string,
    options: {
      filters?: Array<{
        column: string;
        operator: "eq" | "gte" | "lt";
        value: string | number;
      }>;
      orderBy?: {
        column: string;
        ascending?: boolean;
      };
    } = {},
  ) {
    const row = this.applyOptions(this.resolveTableRows(table), options)[0];
    return row ? this.pickColumns(row, columns) : null;
  }

  private resolveTableRows(table: string) {
    if (table === "project_store_pnl_summary") {
      const ledgerEntries = this.tables.ledger_entries ?? [];
      const revenueUsd = ledgerEntries
        .filter((row) => row.direction === "revenue")
        .reduce((total, row) => total + Number(row.amount_usd ?? 0), 0);
      const expenseUsd = ledgerEntries
        .filter((row) => row.direction === "expense")
        .reduce((total, row) => total + Number(row.amount_usd ?? 0), 0);

      return [
        {
          revenue_usd: revenueUsd,
          expense_usd: expenseUsd,
          net_usd: revenueUsd - expenseUsd,
        },
      ];
    }

    if (table === "project_store_payout_summary") {
      const payouts = (this.tables.ledger_entries ?? []).filter(
        (row) =>
          row.direction === "expense" && row.source === "bounty_payout",
      );
      const contributors = new Set(
        payouts
          .map((row) => {
            const metadata = row.metadata;
            if (!metadata || typeof metadata !== "object") {
              return null;
            }

            const walletAddress = (metadata as Record<string, unknown>).walletAddress;
            return typeof walletAddress === "string" && walletAddress.length > 0
              ? walletAddress
              : null;
          })
          .filter(Boolean),
      );

      return [
        {
          total_payout_usd: payouts.reduce(
            (total, row) => total + Number(row.amount_usd ?? 0),
            0,
          ),
          contributors_paid: contributors.size,
          payout_count: payouts.length,
        },
      ];
    }

    if (table === "project_store_treasury_credit_summary") {
      return [
        {
          credited_usd: (this.tables.treasury_credits ?? []).reduce(
            (total, row) => total + Number(row.amount_usd ?? 0),
            0,
          ),
        },
      ];
    }

    return [...(this.tables[table] ?? [])];
  }

  private applyOptions(
    rows: Array<Record<string, unknown>>,
    options: {
      filters?: Array<{
        column: string;
        operator: "eq" | "gte" | "lt";
        value: string | number;
      }>;
      orderBy?: {
        column: string;
        ascending?: boolean;
      };
      limit?: number;
    },
  ) {
    let nextRows = [...rows];

    for (const filter of options.filters ?? []) {
      nextRows = nextRows.filter((row) => {
        const value = row[filter.column];

        if (filter.operator === "eq") {
          return value === filter.value;
        }

        if (filter.operator === "gte") {
          return String(value ?? "") >= String(filter.value);
        }

        return String(value ?? "") < String(filter.value);
      });
    }

    if (options.orderBy) {
      const direction = options.orderBy.ascending === false ? -1 : 1;
      const orderByColumn = options.orderBy.column;
      nextRows.sort((left, right) => {
        const leftValue = left[orderByColumn];
        const rightValue = right[orderByColumn];

        if (leftValue === rightValue) {
          return 0;
        }

        return String(leftValue ?? "") > String(rightValue ?? "")
          ? direction
          : -direction;
      });
    }

    if (typeof options.limit === "number") {
      nextRows = nextRows.slice(0, options.limit);
    }

    return nextRows;
  }

  private pickColumns(row: Record<string, unknown>, columns: string) {
    const selectedColumns = columns
      .split(",")
      .map((column) => column.trim())
      .filter(Boolean);

    if (selectedColumns.length === 1 && selectedColumns[0] === "*") {
      return { ...row };
    }

    return selectedColumns.reduce<Record<string, unknown>>((result, column) => {
      result[column] = row[column];
      return result;
    }, {});
  }
}

describe("project store adapters", () => {
  it("supports the Supabase store contract with shared summaries", async () => {
    const store = createProjectStore({
      driver: "supabase",
      supabaseClient: new FakeSupabaseQueryClient(),
    });

    const activity = await store.recordActivity({
      kind: "payout",
      message: "Paid 0.5 USDC for PR #1",
      metadata: {
        txHash: "0xabc",
      },
    });

    await store.recordRevenue({
      amountUsd: 1.25,
      source: "x402",
      reference: "req_1",
    });
    await store.recordExpense({
      amountUsd: 0.5,
      source: "bounty_payout",
      reference: "pr_1",
      metadata: {
        walletAddress: "0xaaa",
      },
    });
    await store.recordExpense({
      amountUsd: 0.25,
      source: "bounty_payout",
      reference: "pr_2",
      metadata: {
        walletAddress: "0xbbb",
      },
    });
    await store.recordExpense({
      amountUsd: 0.25,
      source: "bounty_payout",
      reference: "pr_3",
      metadata: {
        walletAddress: "0xaaa",
      },
    });
    await store.recordTreasuryCredit({
      amountUsd: 1.25,
      source: "x402",
      reference: "req_1",
    });
    await store.saveIssueBounty({
      issueNumber: 8,
      complexity: "Low",
      bountyUsdc: 0.5,
      model: "x-ai/grok-4.1-fast",
    });

    expect(store.driver).toBe("supabase");
    expect(activity).toEqual({
      id: 1,
      kind: "payout",
      message: "Paid 0.5 USDC for PR #1",
      metadata: {
        txHash: "0xabc",
      },
      createdAt: expect.any(String),
    });
    expect(await store.listActivity()).toEqual([
      {
        id: 1,
        kind: "payout",
        message: "Paid 0.5 USDC for PR #1",
        metadata: {
          txHash: "0xabc",
        },
        createdAt: expect.any(String),
      },
    ]);
    expect(await store.getPnlSummary()).toEqual({
      revenueUsd: 1.25,
      expenseUsd: 1,
      netUsd: 0.25,
    });
    expect(await store.getPayoutSummary()).toEqual({
      totalPayoutUsd: 1,
      contributorsPaid: 2,
      payoutCount: 3,
    });
    expect(await store.getTreasuryCreditTotal()).toBe(1.25);
    expect(
      await store.getDailyExpenseTotal(activity.createdAt.slice(0, 10)),
    ).toBe(1);
    expect(await store.getIssueBounty(8)).toEqual({
      issueNumber: 8,
      complexity: "Low",
      bountyUsdc: 0.5,
      model: "x-ai/grok-4.1-fast",
      createdAt: expect.any(String),
    });
  });
});
