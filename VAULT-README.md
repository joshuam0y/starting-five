# The Vault (private, branch `vault`)

A card-collecting mode at `#/vault`. Not linked anywhere, not live. Only accounts in `vault_testers` can use it.

## Try it locally
1. `python3 -m http.server 8123` in the repo folder.
2. Open `http://localhost:8123/?vaultmock=1#/vault`.
   `?vaultmock=1` uses `js/vault-mock.js` (everything kept in this browser, no account, no allowlist).
   In the console: `VAULT_MOCK.reset()` starts over, `VAULT_MOCK.rich()` adds coins and board picks.

## Go live later
1. Paste `supabase/vault.sql` into the Supabase SQL editor and run it, then `supabase/vault-cards.sql` (cards and sets). Both are safe to run twice.
2. Add testers: `insert into public.vault_testers (user_id, note) select id, 'owner' from public.profiles where username = 'NAME' on conflict do nothing;`
3. Merge `vault` into `main` (bump `sw.js`, add a line to `js/whats-new.js` only when it should be announced).
4. Rebuild cards after a ratings change: `node tools/build-vault-cards.js`, then re-run `supabase/vault-cards.sql`.
5. The rewarded ad is a stub (`vault_refill_energy('ad')`, 3 a day). Wire it to the ad network's reward callback before real use.

## Files
- `js/vault-rules.js` every tunable number and formula (mirrored in `supabase/vault.sql`).
- `tools/build-vault-cards.js` builds `data/vault-cards.js` and `supabase/vault-cards.sql` (cards, 30 starter fives, sets).
- `supabase/vault.sql` tables, RLS, all RPCs. `js/vault-mock.js` same RPCs in localStorage.
- `js/ui-vault.js`, `css/ui-vault.css` the screens.

## TODO (status)
Done:
- Rules module, card catalog (2,846 cards incl. 150 starter and 198 collector), 198 sets.
- Server SQL: tables, RLS, every RPC (state, start by team, lineup, packs, games with quarters and overtime, board, feed, combine, quick-sell, login, missions, energy, ladder, weekly prize, sets, 250 card limit).
- Mock backend with the same RPCs.
- Screens in `js/ui-vault.js` and `css/ui-vault.css`: team picker, home and lineup swap, missions, store with odds and pack flip reveal, cards (count, near-full warning, sort, multi-select sell, sell duplicates, feed, combine), sets with progress bars, silhouettes and claim, game with quarter reveal and overtime, board with tile flips, ladder.
- Tags in `index.html`. One quick mock look: team pick, home, a game and the board drew with no errors.

Left (nice to have):
- The SQL has never been run. Paste it into a throwaway Supabase project first if possible, and fix any typo it reports.
- Ranked in the mock always plays a "Ghost Five" bot (there are no other players in one browser).
- Badges show on the Vault home only, not on the site profile page (#/me).
- Real rewarded ad behind the WATCH AD button.
