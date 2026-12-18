"""소상공인시장진흥공단 상가(상권)정보(공공데이터포털 15083033) 압축 파일에서 서울 파일만 읽어,
24곳 장소 좌표(app/src/data/places_geo.json) 반경 300m 안 업소를 대분류·음식 중분류로 센다 → app/src/data/sangga.json.
    python3 -I prep/sangga.py <받은 zip 경로>
받는 법: data.go.kr/data/15083033/fileData.do 의 CSV(2026년 9월 기준). 표준 라이브러리만."""
import zipfile, sys, io, csv, json, math
from collections import Counter

R = 300.0
zp = sys.argv[1]
G = json.load(open('app/src/data/places_geo.json'))['places']
codes = [p['code'] for p in json.load(open('app/src/data/scorecard.json'))['places']]
pts = {c: (G[c]['lat'], G[c]['lng']) for c in codes if c in G}

def dist(a, b, c, d):
    return math.hypot((d - b) * math.cos(math.radians((a + c) / 2)) * 111320, (c - a) * 110540)

cnt = {c: Counter() for c in pts}; mid = {c: Counter() for c in pts}; tot = 0
for i in zipfile.ZipFile(zp).infolist():
    n = i.filename
    if not (i.flag_bits & 0x800):
        try: n = n.encode('cp437').decode('cp949')
        except Exception: pass
    if not (n.endswith('.csv') and '서울' in n): continue
    with zipfile.ZipFile(zp).open(i) as f:
        for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', errors='replace')):
            tot += 1
            try: lat = float(row['위도']); lng = float(row['경도'])
            except ValueError: continue
            for c, (a, b) in pts.items():
                if abs(lat - a) > 0.004 or abs(lng - b) > 0.005: continue
                if dist(a, b, lat, lng) <= R:
                    cnt[c][row['상권업종대분류명']] += 1
                    if row['상권업종대분류명'] == '음식': mid[c][row['상권업종중분류명']] += 1
res = {'source': '소상공인시장진흥공단 상가(상권)정보 2026년 9월 기준(공공데이터포털 15083033, 서울 파일)', 'radius_m': int(R),
       'center': '서울시 실시간 도시데이터 장소 좌표(places_geo.json)', 'seoulRows': tot,
       'note': '장소 가운데 점에서 반경 300m 안 업소 수. 지금 영업 중인지·밤에 여는지는 알 수 없음.',
       'places': {c: {'all': sum(cnt[c].values()), 'food': cnt[c]['음식'], 'byFood': dict(mid[c].most_common(6)),
                      'byMajor': dict(cnt[c].most_common(5))} for c in pts}}
json.dump(res, open('app/src/data/sangga.json', 'w'), ensure_ascii=False, indent=1)
print(tot, len(pts))
