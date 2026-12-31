# Budget Ball's shorter seasons (short.csv): players with 15 or more games who missed the main list's 41 games and 1,500 minutes,
# like Tatum in 2025-26. Same stats, rating and price line as the main list, with their own ids: saved teams keep ids, so an id
# already in short.csv never changes and new rows go to the end.
# Run: python3 tools/budget-ball/short-seasons.py /path/to/nba-budget-ball
import sys, os, unicodedata
import numpy as np, pandas as pd
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), 'short.csv')
d = pd.read_csv(os.path.join(SRC, 'normalizedstats223.csv')); d.columns = d.columns.str.strip().str.lower()
main = pd.concat([pd.read_csv(os.path.join(SRC, 'public', f)) for f in ('all_nba_filtered.csv', 'current_nba_filtered.csv')])
key = lambda n: ''.join(c for c in unicodedata.normalize('NFD', str(n)) if not unicodedata.combining(c)).lower().replace('.', '').replace("'", '').replace(' jr', '').strip()
have = set(zip(main.fullName.map(key), main.season, main.tm.str.upper()))
d = d[~d.tm.str.upper().isin(['TOT', '2TM', '3TM', '4TM', '5TM']) & (d.g >= 15) & (d.mp >= np.where(d.season >= 2024, 300, 500))]
d = d[[(key(p), s, t.upper()) not in have for p, s, t in zip(d.player, d.season, d.tm)]].drop_duplicates(['player', 'season', 'tm'])
POS = {'PG': 'PG', 'G': 'PG', 'SG': 'SG', 'G-F': 'SG', 'GF': 'SG', 'SF': 'SF', 'F': 'SF', 'F-G': 'SF', 'FG': 'SF', 'PF': 'PF', 'F-C': 'PF', 'FC': 'PF', 'C': 'C', 'C-F': 'C', 'CF': 'C'}
def pos(p):
    p = str(p).strip().upper()
    return POS.get(p) or next((POS[k] for k in POS if p.startswith(k)), 'SF')
x = lambda c: pd.to_numeric(d[c], errors='coerce').fillna(0)
pc = lambda c: x(c).where(x(c) > 1, x(c) * 100)
h = '_per_100_poss'; fga, fta, pts = x('fga' + h), x('fta' + h), x('pts' + h); den = 2 * (fga + .44 * fta)
o = pd.DataFrame({'fullName': d.player, 'pos': d.pos.map(pos), 'season': d.season, 'tm': d.tm.str.upper(), 'pts': pts.round(1), 'ast': x('ast' + h).round(1), 'reb': x('trb' + h).round(1),
    'stl': x('stl' + h).round(2), 'blk': x('blk' + h).round(2), 'tov': x('tov' + h).round(1), 'fg': pc('fg_percent').round(1), 'ts': np.where(den > 0, (pts / den.where(den > 0, 1) * 100).round(1), 50),
    'tR': np.where(fga > 0, (x('x3pa' + h) / fga.where(fga > 0, 1)).round(2), 0), 'ftPct': pc('ft_percent').round(1), 'ftRate': np.where(fga > 0, (fta / fga.where(fga > 0, 1)).round(2), 0), 'tpPct': pc('x3p_percent').round(1), 'g': d.g.astype(int)})
o.loc[(o.season < 1978) & (o.tov <= 0), 'tov'] = np.maximum(.8, (o.pts + o.ast * 1.5) * .07).round(1)
o['rating'] = (o.pts + o.ast * 1.5 + o.reb * 1.1 + o.stl * 2.2 + o.blk * 1.8 - o.tov * 1.2 + (o.fg - 44) * .4 + (o.ts - 54) * .3).round(1)
a, b = np.polyfit(main.rating, main.cost, 1); o['cost'] = (b + a * o.rating).round().clip(5, 40).astype(int)
o = o[(o.pts >= 1) & (o.rating > 0)]
# the short label (J. Tatum '26): a longer first name when two teammates would share it
used = set(zip(main.name, main.season, main.tm.str.upper()))
def label(r):
    w = r.fullName.split(); last = ' '.join(w[1:]) or w[0]
    for n in range(1, len(w[0]) + 1):
        t = (w[0][:n] + '. ' + last + " '" + str(r.season)[2:], r.season, r.tm)
        if t not in used: break
    used.add(t); return t[0]
o = o.sort_values(['season', 'rating'], ascending=False); o.insert(0, 'name', o.apply(label, axis=1))
ids, order = {}, []
if os.path.exists(OUT):
    old = pd.read_csv(OUT); ids = {(r.fullName, r.season, r.tm): r.id for r in old.itertuples()}
nxt = max(ids.values(), default=100000)
for r in o.itertuples():
    k = (r.fullName, r.season, r.tm)
    if k not in ids: nxt += 1; ids[k] = nxt
    order.append(ids[k])
o['id'] = order; o.sort_values('id').to_csv(OUT, index=False)
print(len(o), 'short seasons,', os.path.getsize(OUT) // 1024, 'KB'); print(o[(o.season == 2026) & (o.tm == 'BOS')].to_string())
