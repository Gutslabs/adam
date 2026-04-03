import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import type {
  ActivityEntry,
  IssueBounty,
  ProjectStore,
} from "./projectStoreTypes";

const parseMetadata = (value: string | null) => {
  if (!value) {
    return {};
  }

  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export const createSqliteProjectStore = ({
  path = "data/automaintainer.sqlite",
}: {
  path?: string;
} = {}): ProjectStore => {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const database = new Database(path, {
    create: true,
  });

  database.exec(`
    CREATE TABLE IF NOT EXISTS activity_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      direction TEXT NOT NULL CHECK(direction IN ('revenue', 'expense')),
      amount_usd REAL NOT NULL,
      source TEXT NOT NULL,
      reference TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issue_bounties (
      issue_number INTEGER PRIMARY KEY,
      complexity TEXT NOT NULL,
      bounty_usdc REAL NOT NULL,
      model TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS treasury_credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount_usd REAL NOT NULL,
      source TEXT NOT NULL,
      reference TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const insertActivity = database.prepare(
    `INSERT INTO activity_events (kind, message, metadata, created_at)
     VALUES (?, ?, ?, ?)`,
  );
  const listActivity = database.prepare(
    `SELECT id, kind, message, metadata, created_at
     FROM activity_events
     ORDER BY id DESC
     LIMIT ?`,
  );
  const insertLedger = database.prepare(
    `INSERT INTO ledger_entries (direction, amount_usd, source, reference, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const pnlSummary = database.prepare(
    `SELECT
        COALESCE(SUM(CASE WHEN direction = 'revenue' THEN amount_usd END), 0) AS revenue_usd,
        COALESCE(SUM(CASE WHEN direction = 'expense' THEN amount_usd END), 0) AS expense_usd
     FROM ledger_entries`,
  );
  const insertTreasuryCredit = database.prepare(
    `INSERT INTO treasury_credits (amount_usd, source, reference, metadata, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const dailyExpense = database.prepare(
    `SELECT COALESCE(SUM(amount_usd), 0) AS expense_usd
     FROM ledger_entries
     WHERE direction = 'expense'
       AND substr(created_at, 1, 10) = ?`,
  );
  const treasuryCreditSummary = database.prepare(
    `SELECT COALESCE(SUM(amount_usd), 0) AS credited_usd
     FROM treasury_credits`,
  );
  const bountyPayoutEntries = database.prepare(
    `SELECT amount_usd, metadata
     FROM ledger_entries
     WHERE direction = 'expense'
       AND source = 'bounty_payout'`,
  );
  const upsertIssueBounty = database.prepare(
    `INSERT INTO issue_bounties (issue_number, complexity, bounty_usdc, model, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(issue_number) DO UPDATE SET
       complexity = excluded.complexity,
       bounty_usdc = excluded.bounty_usdc,
       model = excluded.model,
       created_at = excluded.created_at`,
  );
  const selectIssueBounty = database.prepare(
    `SELECT issue_number, complexity, bounty_usdc, model, created_at
     FROM issue_bounties
     WHERE issue_number = ?`,
  );

  return {
    driver: "sqlite",

    close() {
      database.close();
    },

    async recordActivity({ kind, message, metadata = {} }) {
      const createdAt = new Date().toISOString();
      const result = insertActivity.run(
        kind,
        message,
        JSON.stringify(metadata),
        createdAt,
      );

      return {
        id: Number(result.lastInsertRowid),
        kind,
        message,
        metadata,
        createdAt,
      };
    },

    async listActivity(limit = 12) {
      return (
        listActivity.all(limit) as Array<{
          id: number;
          kind: string;
          message: string;
          metadata: string | null;
          created_at: string;
        }>
      ).map((row) => ({
        id: Number(row.id),
        kind: String(row.kind),
        message: String(row.message),
        metadata: parseMetadata(row.metadata as string | null),
        createdAt: String(row.created_at),
      }));
    },

    async recordRevenue({ amountUsd, source, reference, metadata = {} }) {
      insertLedger.run(
        "revenue",
        amountUsd,
        source,
        reference,
        JSON.stringify(metadata),
        new Date().toISOString(),
      );
    },

    async recordExpense({ amountUsd, source, reference, metadata = {} }) {
      insertLedger.run(
        "expense",
        amountUsd,
        source,
        reference,
        JSON.stringify(metadata),
        new Date().toISOString(),
      );
    },

    async recordTreasuryCredit({ amountUsd, source, reference, metadata = {} }) {
      insertTreasuryCredit.run(
        amountUsd,
        source,
        reference,
        JSON.stringify(metadata),
        new Date().toISOString(),
      );
    },

    async getPnlSummary() {
      const row = pnlSummary.get() as {
        revenue_usd: number;
        expense_usd: number;
      };

      return {
        revenueUsd: Number(row.revenue_usd),
        expenseUsd: Number(row.expense_usd),
        netUsd: Number(row.revenue_usd) - Number(row.expense_usd),
      };
    },

    async getPayoutSummary() {
      const rows = bountyPayoutEntries.all() as Array<{
        amount_usd: number;
        metadata: string | null;
      }>;
      const contributors = new Set<string>();
      let totalPayoutUsd = 0;

      for (const row of rows) {
        totalPayoutUsd += Number(row.amount_usd);
        const metadata = parseMetadata(row.metadata);
        const walletAddress = metadata.walletAddress;

        if (typeof walletAddress === "string" && walletAddress.length > 0) {
          contributors.add(walletAddress);
        }
      }

      return {
        totalPayoutUsd,
        contributorsPaid: contributors.size,
        payoutCount: rows.length,
      };
    },

    async getDailyExpenseTotal(dayIsoDate = new Date().toISOString().slice(0, 10)) {
      const row = dailyExpense.get(dayIsoDate) as {
        expense_usd: number;
      };

      return Number(row.expense_usd);
    },

    async getTreasuryCreditTotal() {
      const row = treasuryCreditSummary.get() as {
        credited_usd: number;
      };

      return Number(row.credited_usd);
    },

    async saveIssueBounty({ issueNumber, complexity, bountyUsdc, model }) {
      const createdAt = new Date().toISOString();
      upsertIssueBounty.run(issueNumber, complexity, bountyUsdc, model, createdAt);

      return {
        issueNumber,
        complexity,
        bountyUsdc,
        model,
        createdAt,
      };
    },

    async getIssueBounty(issueNumber) {
      const row = selectIssueBounty.get(issueNumber) as
        | {
            issue_number: number;
            complexity: IssueBounty["complexity"];
            bounty_usdc: number;
            model: string;
            created_at: string;
          }
        | undefined;

      if (!row) {
        return null;
      }

      return {
        issueNumber: Number(row.issue_number),
        complexity: row.complexity,
        bountyUsdc: Number(row.bounty_usdc),
        model: row.model,
        createdAt: row.created_at,
      };
    },
  };
};
