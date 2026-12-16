"""서울시 자료 안의 KST 시각을 밤의 일곱 칸에 맞춘다."""
import csv
import gzip
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HALF = timedelta(minutes=30)
DAY = timedelta(days=1)


def read_rows():
    with gzip.open(ROOT / "data/snap.tsv.gz", "rt", encoding="utf-8") as stream:
        return list(csv.DictReader(stream, delimiter="\t"))


@lru_cache(maxsize=None)
def stamp(value, fmt):
    return datetime.strptime(value, fmt)


def aligned(t):
    base = t.replace(minute=0) + HALF * ((t.minute + 15) // 30)
    return base if abs(t - base) <= timedelta(minutes=10) else None


def times(day):
    start = datetime.combine(day, datetime.min.time()) + timedelta(hours=22)
    return [start + HALF*i for i in range(7)]


def midpoint(low, high):
    return (int(low) + int(high)) / 2


class Snapshot:
    def __init__(self, rows):
        self.names = {}
        self.files = {}
        self.population = {}
        self.payments = {}
        self.population_times = {}
        self.payment_times = {}
        self.late = set()
        self.skipped = []
        self.timestamps = []
        self.payment_places = set()
        self.population_discarded = 0
        self.payment_duplicates = 0
        self.payment_late = 0
        seen = set()
        for row in sorted(rows, key=lambda r: r["file_ts"]):
            place = row["place"]
            file_time = stamp(row["file_ts"], "%Y%m%d_%H%M")
            self.timestamps.append(file_time)
            self.names.setdefault(place, place)
            if row["parse"] != "ok":
                self.skipped.append(row["file"])
                continue
            if row["area_nm"]:
                self.names[place] = row["area_nm"]
            self.files[place, file_time] = row
            if row["ppltn_time"] and row["pmin"] and row["pmax"]:
                t = stamp(row["ppltn_time"], "%Y-%m-%d %H:%M")
                slot = aligned(t)
                if slot is None:
                    self.population_discarded += 1
                else:
                    key = place, slot
                    candidate = (abs(t-slot), midpoint(row["pmin"], row["pmax"]), row["congest"])
                    if key not in self.population or candidate[0] <= self.population[key][0]:
                        self.population[key] = candidate
                        self.population_times[key] = t.strftime("%H:%M")
            if row["cmrcl_time"] and row["pay_cnt"]:
                self.payment_places.add(place)
                t = stamp(row["cmrcl_time"], "%Y%m%d %H%M")
                if (place, t) in seen:
                    self.payment_duplicates += 1
                    continue
                seen.add((place, t))
                key = place, t.replace(minute=30 * (t.minute // 30))
                if file_time - t > timedelta(hours=1):
                    self.late.add(key)
                    self.payment_late += 1
                self.payment_times[key] = max(self.payment_times.get(key, ""), t.strftime("%H:%M"))
                self.payments[key] = self.payments.get(key, 0) + int(row["pay_cnt"])

    def slots(self, place, day):
        slots = []
        for t in times(day):
            key = place, t
            _, population, congestion = self.population.get(key, (None, None, None))
            payment = self.payments.get(key, "갱신 없음" if place in self.payment_places else "결제 자료 없음")
            slots.append(dict(time=t.strftime("%H:%M"), population=population if population is not None else "수집 없음",
                              congestion=congestion, payment=payment))
        return slots
