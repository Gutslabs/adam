drop view if exists public.project_store_treasury_credit_summary;
drop view if exists public.project_store_payout_summary;
drop view if exists public.project_store_pnl_summary;

drop index if exists public.treasury_credits_created_at_idx;
drop index if exists public.ledger_entries_direction_source_created_at_idx;
drop index if exists public.activity_events_created_at_idx;

drop table if exists public.treasury_credits;
drop table if exists public.issue_bounties;
drop table if exists public.ledger_entries;
drop table if exists public.activity_events;
