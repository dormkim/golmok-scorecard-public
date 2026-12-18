"""srv1에서 돈다. 서울 열린데이터광장 키(수집 폴더의 키 파일)로 서울시 상권분석서비스를 받아
24곳 근처 상권의 분기별 추정매출(시간대별)과 점포 수를 /tmp/golmok_sangkwon.json 에 쓴다. 키는 출력하지 않는다.
쓰기: ssh srv1 "python3 - <수집 폴더>" < srv1_sangkwon.py
"""
import json, math, os, sys, time, urllib.request, urllib.parse, glob

SAVED = os.path.expanduser('~/.config/contest/seoul_open.key')   # 다음부터는 여기서 읽는다(개인 폴더를 건드리지 않게)
folder = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '.')
key = None
if os.path.exists(SAVED):
    key = open(SAVED).read().strip(); f = SAVED
cands = sorted(glob.glob(os.path.join(folder, '*key*')) + glob.glob(os.path.join(folder, '*.env')) + glob.glob(os.path.join(folder, '.env')))
for f in ([] if key else cands):
    try:
        txt = open(f).read().strip()
    except Exception:
        continue
    for line in txt.splitlines():
        v = line.split('=', 1)[-1].strip().strip('"\'')
        if 20 <= len(v) <= 60 and v.isalnum():
            key = v; break
    if key: break
if not key:
    print('키 파일을 찾지 못함. 후보:', [os.path.basename(c) for c in cands]); sys.exit(1)
print('키 찾음(값은 출력 안 함), 파일:', os.path.basename(f))
if not os.path.exists(SAVED):
    os.makedirs(os.path.dirname(SAVED), exist_ok=True)
    fd = os.open(SAVED, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.write(fd, key.encode()); os.close(fd)
    print('키 사본 저장: ~/.config/contest/seoul_open.key (권한 600)')

def call(svc, s, e, *params):
    path = '/'.join(urllib.parse.quote(str(p)) for p in params)
    url = f'http://openapi.seoul.go.kr:8088/{key}/json/{svc}/{s}/{e}/' + (path + '/' if path else '')
    for t in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                d = json.loads(r.read().decode('utf-8'))
            body = d.get(svc) or {}
            code = (body.get('RESULT') or d.get('RESULT') or {}).get('CODE', '')
            return body.get('row', []), body.get('list_total_count', 0), code
        except Exception as ex:
            err = str(ex).replace(key, '<키>'); time.sleep(1 + t)
    print('호출 실패', svc, s, err); return [], 0, 'ERR'

def fetch_all(svc, *params):
    rows, total, code = call(svc, 1, 1000, *params)
    out = list(rows)
    n = 1001
    while n <= total:
        r, _, _ = call(svc, n, n + 999, *params); out += r; n += 1000
    return out, total, code

# EPSG:5181 (중부원점, GRS80, lat0 38, lon0 127, k 1, FE 200000, FN 500000) → 위경도
def tm_to_wgs(x, y):
    a = 6378137.0; f = 1 / 298.257222101; e2 = 2 * f - f * f; k0 = 1.0
    lat0 = math.radians(38.0); lon0 = math.radians(127.0); FE, FN = 200000.0, 500000.0
    def M(p):
        return a * ((1 - e2/4 - 3*e2**2/64 - 5*e2**3/256) * p - (3*e2/8 + 3*e2**2/32 + 45*e2**3/1024) * math.sin(2*p)
                    + (15*e2**2/256 + 45*e2**3/1024) * math.sin(4*p) - (35*e2**3/3072) * math.sin(6*p))
    M1 = M(lat0) + (y - FN) / k0
    mu = M1 / (a * (1 - e2/4 - 3*e2**2/64 - 5*e2**3/256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p1 = mu + (3*e1/2 - 27*e1**3/32) * math.sin(2*mu) + (21*e1**2/16 - 55*e1**4/32) * math.sin(4*mu) + (151*e1**3/96) * math.sin(6*mu) + (1097*e1**4/512) * math.sin(8*mu)
    ep2 = e2 / (1 - e2)
    C1 = ep2 * math.cos(p1)**2; T1 = math.tan(p1)**2
    N1 = a / math.sqrt(1 - e2 * math.sin(p1)**2); R1 = a * (1 - e2) / (1 - e2 * math.sin(p1)**2)**1.5
    D = (x - FE) / (N1 * k0)
    lat = p1 - (N1 * math.tan(p1) / R1) * (D**2/2 - (5 + 3*T1 + 10*C1 - 4*C1**2 - 9*ep2) * D**4/24 + (61 + 90*T1 + 298*C1 + 45*T1**2 - 252*ep2 - 3*C1**2) * D**6/720)
    lon = lon0 + (D - (1 + 2*T1 + C1) * D**3/6 + (5 - 2*C1 + 28*T1 - 3*C1**2 + 8*ep2 + 24*T1**2) * D**5/120) / math.cos(p1)
    return math.degrees(lat), math.degrees(lon)

out = {'made': time.strftime('%Y-%m-%d %H:%M'), 'source': '서울 열린데이터광장 서울시 상권분석서비스', 'services': {}}
relm, total, code = fetch_all('TbgisTrdarRelm')
print('상권 영역', len(relm), code)
if relm: print('영역 칸', list(relm[0].keys()))
areas = []
for r in relm:
    try:
        lat, lng = tm_to_wgs(float(r.get('XCNTS_VALUE')), float(r.get('YDNTS_VALUE')))
    except Exception:
        continue
    areas.append({'code': r.get('TRDAR_CD'), 'name': r.get('TRDAR_CD_NM'), 'kind': r.get('TRDAR_SE_CD_NM'), 'gu': r.get('SIGNGU_CD_NM') or r.get('SIGNGU_CD'), 'lat': round(lat, 6), 'lng': round(lng, 6)})
out['areas'] = areas
codes = {a['code'] for a in areas}

for svc in ('VwsmTrdarSelngQq', 'VwsmTrdarStorQq'):
    got = {}
    for q in ('20263', '20262', '20261', '20254', '20253', '20252'):
        rows, total, code = fetch_all(svc, q)
        print(svc, q, len(rows), total, code)
        if rows:
            got[q] = rows
            if svc == 'VwsmTrdarSelngQq' and len(got) == 1: print('매출 칸', list(rows[0].keys()))
        if len(got) >= 4: break
    out['services'][svc] = got

json.dump(out, open('/tmp/golmok_sangkwon.json', 'w'), ensure_ascii=False)
print('저장 /tmp/golmok_sangkwon.json', os.path.getsize('/tmp/golmok_sangkwon.json'))
