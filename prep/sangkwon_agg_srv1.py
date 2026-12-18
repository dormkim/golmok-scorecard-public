# srv1에서: ssh srv1 "python3 -" < prep/sangkwon_agg_srv1.py  (먼저 prep/sangkwon_fetch_srv1.py, 장소 좌표는 /tmp/golmok_places_geo.json로 복사)
import json, math
from collections import defaultdict
d = json.load(open('/tmp/golmok_sangkwon.json'))
G = json.load(open('/tmp/golmok_places_geo.json'))['places']
def dist(a,b,c,e): return math.hypot((e-b)*math.cos(math.radians((a+c)/2))*111320,(c-a)*110540)
stor = d['services']['VwsmTrdarStorQq']; sel = d['services']['VwsmTrdarSelngQq']
print('점포 칸', list(next(iter(stor.values()))[0].keys()))
areas = d['areas']
out = {'source': d['source']+' (추정매출-상권, 점포-상권, 상권영역)', 'made': d['made'], 'quarters': sorted(sel.keys()), 'places': {}}
for code, g in G.items():
    near = sorted(((dist(g['lat'],g['lng'],a['lat'],a['lng']), a) for a in areas), key=lambda x: x[0])
    pick = [a for dd,a in near if dd <= 500][:3]
    codes = {a['code'] for a in pick}
    q = {}
    for yq, rows in sel.items():
        t = defaultdict(float); ind = defaultdict(float)
        for r in rows:
            if r['TRDAR_CD'] not in codes: continue
            for k in ('THSMON_SELNG_AMT','TMZON_17_21_SELNG_AMT','TMZON_21_24_SELNG_AMT','TMZON_00_06_SELNG_AMT','MDWK_SELNG_AMT','WKEND_SELNG_AMT','TMZON_21_24_SELNG_CO','TMZON_00_06_SELNG_CO','THSMON_SELNG_CO'):
                t[k] += float(r.get(k) or 0)
            ind[r['SVC_INDUTY_CD_NM']] += float(r.get('TMZON_21_24_SELNG_AMT') or 0) + float(r.get('TMZON_00_06_SELNG_AMT') or 0)
        top = sorted(ind.items(), key=lambda x: -x[1])[:5]
        q[yq] = {k: round(v) for k, v in t.items()} | {'nightTop': [[n, round(v)] for n, v in top]}
    sq = {}
    for yq, rows in stor.items():
        s = 0
        for r in rows:
            if r['TRDAR_CD'] in codes: s += int(float(r.get('STOR_CO') or 0))
        sq[yq] = s
    out['places'][code] = {'areas': [{'code': a['code'], 'name': a['name'], 'kind': a['kind'], 'm': round(dd)} for dd, a in near[:3] if a in pick], 'sales': q, 'stores': sq}
json.dump(out, open('/tmp/golmok_sangkwon_24.json','w'), ensure_ascii=False, indent=1)
import os; print('ok', os.path.getsize('/tmp/golmok_sangkwon_24.json'))
