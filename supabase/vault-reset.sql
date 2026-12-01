-- ONE TIME: wipes every tester's Vault progress (cards, wallet, board, lineup, five, matches, ladder, weeks, set claims, daily).
-- Run it once, right after supabase/vault.sql, before the new starters. Do NOT run it again after launch.
truncate public.vault_cards, public.vault_wallet, public.vault_boards, public.vault_lineups, public.vault_fives,
  public.vault_matches, public.vault_ladder, public.vault_weeks, public.vault_set_claims, public.vault_daily restart identity;
