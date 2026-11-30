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

Left:
- `js/ui-vault.js` screens (team picker, home and lineup, store with pack reveal, collection with feed, combine, multi-select sell, sell duplicates, sort, 212/250 count, collections with silhouettes and claim, game screen with quarter reveal, board with flips, ladder).
- `css/ui-vault.css`.
- Script and stylesheet tags in `index.html` near `js/ui-cup.js`.
- Add starter fives, collections and the card limit to SPEC.md.
- One quick browser look with `?vaultmock=1`.
