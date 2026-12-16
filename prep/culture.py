"""서울시 문화행사 정보를 행사장 둘레(500m)와 밤 날짜로 붙인다.

끝나는 시각은 고르지 않는다. 행사시간 글(PRO_TIME)을 원문 그대로 넘긴다.
"""
import csv
from math import asin, cos, radians, sin, sqrt

from .nights import ROOT

RADIUS_M = 500


def distance_m(lat1, lot1, lat2, lot2):
    p1, p2 = radians(lat1), radians(lat2)
    a = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(radians(lot2 - lot1) / 2) ** 2
    return 2 * 6_371_000 * asin(sqrt(a))


def read_tsv(path):
    with path.open(encoding="utf-8") as file:
        return list(csv.DictReader(file, delimiter="\t"))


def culture_near(events, points, radius=RADIUS_M):
    """행사장마다 둘레 안 행사 목록. 좌표가 비거나 숫자가 아니면 뺀다."""
    found = {}
    for point in points:
        lat, lot = float(point["lat"]), float(point["lot"])
        near = []
        for event in events:
            try:
                d = distance_m(lat, lot, float(event["lat"]), float(event["lot"]))
            except ValueError:
                continue
            if d <= radius:
                near.append(dict(title=event["title"], place=event["place"], time=event["pro_time"],
                                 start=event["strtdate"][:10], end=event["end_date"][:10], meters=round(d)))
        found[point["venue"]] = sorted(near, key=lambda e: (e["start"], e["title"]))
    return found


def culture_data():
    events = read_tsv(ROOT / "data/culture.tsv")
    points = read_tsv(ROOT / "prep/venue_points.tsv")
    source = (ROOT / "data/culture.meta.txt").read_text(encoding="utf-8").strip()
    return dict(radius=RADIUS_M, source=source, venues=culture_near(events, points))
