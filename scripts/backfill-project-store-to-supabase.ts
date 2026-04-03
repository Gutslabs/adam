import { Database } from "bun:sqlite";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";

loadDotenv({
  path: ".env.local",
  quiet: true,
});

const sqlitePath = Bun.env.PROJECT_STORE_SQLITE_PATH ?? "data/automaintainer.sqlite";
const supabaseUrl = Bun.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = Bun.env.SUPABASE_SECRET_KEY ?? Bun.env.SUPABASE_SERVICE_ROLE_KEY;
const forceBackfill = Bun.env.SUPABASE_BACKFILL_FORCE === "1";

if (!supabaseUrl || !supabaseKey) {
  throw new Error("missing_supabase_credentials_for_backfill");
}

const client = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
});

const database = new Database(sqlitePath);

type ActivityRow = {
  kind: string;
  message: string;
  metadata: string | null;
  created_at: string;
};

type LedgerRow = {
  direction: string;
  amount_usd: number;
  source: string;
  reference: string;
  metadata: string | null;
  created_at: string;
};

type IssueBountyRow = {
  issue_number: number;
  complexity: "Low" | "Med" | "High";
  bounty_usdc: number;
  model: string;
  created_at: string;
};

type TreasuryCreditRow = {
  amount_usd: number;
  source: string;
  reference: string;
  metadata: string | null;
  created_at: string;
};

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

const throwIfError = (
  error: { message: string; details?: string | null; hint?: string | null } | null,
  table: string,
) => {
  if (!error) {
    return;
  }

  const extra = [error.details, error.hint].filter(Boolean).join(" | ");
  throw new Error(`supabase_backfill_${table}: ${error.message}${extra ? ` (${extra})` : ""}`);
};

const checkRemoteCount = async (table: string) => {
  const { count, error } = await client
    .from(table)
    .select("*", { count: "exact", head: true });

  throwIfError(error, table);
  return count ?? 0;
};

const activityRows = database
  .query(
    `SELECT kind, message, metadata, created_at
     FROM activity_events
     ORDER BY id ASC`,
  )
  .all() as ActivityRow[];

const ledgerRows = database
  .query(
    `SELECT direction, amount_usd, source, reference, metadata, created_at
     FROM ledger_entries
     ORDER BY id ASC`,
  )
  .all() as LedgerRow[];

const issueBountyRows = database
  .query(
    `SELECT issue_number, complexity, bounty_usdc, model, created_at
     FROM issue_bounties
     ORDER BY issue_number ASC`,
  )
  .all() as IssueBountyRow[];

const treasuryCreditRows = database
  .query(
    `SELECT amount_usd, source, reference, metadata, created_at
     FROM treasury_credits
     ORDER BY id ASC`,
  )
  .all() as TreasuryCreditRow[];

const backfill = async () => {
  const remoteCounts = {
    activity_events: await checkRemoteCount("activity_events"),
    ledger_entries: await checkRemoteCount("ledger_entries"),
    issue_bounties: await checkRemoteCount("issue_bounties"),
    treasury_credits: await checkRemoteCount("treasury_credits"),
  };

  if (!forceBackfill && Object.values(remoteCounts).some((count) => count > 0)) {
    throw new Error(
      `supabase_backfill_target_not_empty:${JSON.stringify(remoteCounts)}`,
    );
  }

  if (activityRows.length > 0) {
    const { error } = await client.from("activity_events").insert(
      activityRows.map((row) => ({
        kind: row.kind,
        message: row.message,
        metadata: parseMetadata(row.metadata),
        created_at: row.created_at,
      })),
    );
    throwIfError(error, "activity_events");
  }

  if (ledgerRows.length > 0) {
    const { error } = await client.from("ledger_entries").insert(
      ledgerRows.map((row) => ({
        direction: row.direction,
        amount_usd: row.amount_usd,
        source: row.source,
        reference: row.reference,
        metadata: parseMetadata(row.metadata),
        created_at: row.created_at,
      })),
    );
    throwIfError(error, "ledger_entries");
  }

  if (issueBountyRows.length > 0) {
    const { error } = await client.from("issue_bounties").upsert(
      issueBountyRows.map((row) => ({
        issue_number: row.issue_number,
        complexity: row.complexity,
        bounty_usdc: row.bounty_usdc,
        model: row.model,
        created_at: row.created_at,
      })),
      {
        onConflict: "issue_number",
      },
    );
    throwIfError(error, "issue_bounties");
  }

  if (treasuryCreditRows.length > 0) {
    const { error } = await client.from("treasury_credits").insert(
      treasuryCreditRows.map((row) => ({
        amount_usd: row.amount_usd,
        source: row.source,
        reference: row.reference,
        metadata: parseMetadata(row.metadata),
        created_at: row.created_at,
      })),
    );
    throwIfError(error, "treasury_credits");
  }

  console.log(
    JSON.stringify({
      ok: true,
      sqlitePath,
      backfilled: {
        activity_events: activityRows.length,
        ledger_entries: ledgerRows.length,
        issue_bounties: issueBountyRows.length,
        treasury_credits: treasuryCreditRows.length,
      },
    }),
  );
};

try {
  await backfill();
} finally {
  database.close();
}
