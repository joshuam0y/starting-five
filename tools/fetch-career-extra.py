#!/usr/bin/env python3
# Downloads Basketball-Reference season totals (leagues/NBA_YYYY_totals.html) for turnovers, fouls and triple-doubles.
# -> tools/career-extra-cache.json   { "2019": [[bbrefId, "TEAM", g, tov, pf, td], ...] }  (TOT rows for multi-team seasons; blank stat = null)
import json, os, re, subprocess, sys, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'tools', 'career-extra-cache.json')
cache = json.load(open(OUT)) if os.path.exists(OUT) else {}
years = [int(a) for a in sys.argv[1:]] or list(range(2026, 1946, -1))
def get(url):
    for attempt in range(4):
        r = subprocess.run(['curl', '-sL', '-m', '40', '-A', 'Mozilla/5.0', '-w', '\n%{http_code}', url], capture_output=True)
        body, code = r.stdout.decode('utf8', 'ignore').rsplit('\n', 1)
        if code == '200': return body
        time.sleep(60 * (attempt + 1))
    return None
def cell(tr, stat):
    m = re.search(r'data-stat="%s"[^>]*>(.*?)</td>' % stat, tr, re.S)
    if not m: return None
    t = re.sub(r'<[^>]+>', '', m.group(1)).strip()
    return int(t) if t.isdigit() else None
for y in years:
    if str(y) in cache: continue
    body = get('https://www.basketball-reference.com/leagues/%s_%d_totals.html' % ('BAA' if y <= 1949 else 'NBA', y))
    if not body: print('gave up', y, flush=True); continue
    rows = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', body, re.S):
        pid = re.search(r'/players/[a-z]/([a-z]+[0-9]{2})\.html', tr)
        tm = re.search(r'data-stat="team_name_abbr"[^>]*>(?:<a[^>]*>)?([A-Z0-9]{2,3})', tr)
        if not pid or not tm: continue
        rows.append([pid.group(1), tm.group(1), cell(tr, 'games'), cell(tr, 'tov'), cell(tr, 'pf'), cell(tr, 'tpl_dbl')])
    cache[str(y)] = rows
    json.dump(cache, open(OUT, 'w'), separators=(',', ':'))
    print(y, len(rows), rows[0] if rows else None, flush=True)
    time.sleep(5)
print('done', flush=True)
