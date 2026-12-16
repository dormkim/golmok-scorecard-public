"""서울시 문화행사 정보(culturalEventInfo)를 받아 기간이 겹치는 행사만 TSV로 낸다.

수집 서버에서 돌린다(열린데이터광장 인증키는 수집 서버에만 둔다):
    python3 fetch_culture.py <키 파일> <시작 YYYY-MM-DD> <끝 YYYY-MM-DD> > culture.tsv
키는 출력하지 않는다. 표준 라이브러리만 쓴다.
"""
import csv
import json
import sys
import urllib.request

FIELDS = ["TITLE", "CODENAME", "GUNAME", "PLACE", "STRTDATE", "END_DATE", "PRO_TIME", "LAT", "LOT", "IS_FREE", "ORG_NAME"]
PAGE = 1000


def fetch(key, start, end):
    url = f"http://openapi.seoul.go.kr:8088/{key}/json/culturalEventInfo/{start}/{end}/"
    with urllib.request.urlopen(url, timeout=30) as response:
        body = json.load(response)["culturalEventInfo"]
    if body["RESULT"]["CODE"] != "INFO-000":
        raise SystemExit(f"API 오류 {body['RESULT']['CODE']}")
    return body["list_total_count"], body["row"]


def main():
    key_path, first, last = sys.argv[1:4]
    key = open(key_path, encoding="utf-8").read().strip()
    total, rows = fetch(key, 1, PAGE)
    for start in range(PAGE + 1, total + 1, PAGE):
        rows += fetch(key, start, min(start + PAGE - 1, total))[1]
    if len(rows) != total:
        raise SystemExit(f"받은 행 {len(rows)} != 전체 {total}")
    writer = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
    writer.writerow([f.lower() for f in FIELDS])
    kept = 0
    for row in rows:
        if row["STRTDATE"][:10] <= last and row["END_DATE"][:10] >= first:
            writer.writerow([" ".join(str(row[f]).split()) for f in FIELDS])
            kept += 1
    print(f"전체 {total}행, 기간 {first}~{last}와 겹치는 {kept}행", file=sys.stderr)


if __name__ == "__main__":
    main()
