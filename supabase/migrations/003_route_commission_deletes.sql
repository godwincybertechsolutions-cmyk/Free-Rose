begin;

drop policy if exists "Users can delete their own draft commissions" on public.custom_commissions;

commit;
