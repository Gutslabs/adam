alter view public.project_store_pnl_summary
set (security_invoker = true);

alter view public.project_store_payout_summary
set (security_invoker = true);

alter view public.project_store_treasury_credit_summary
set (security_invoker = true);
