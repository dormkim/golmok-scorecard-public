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
        self.commerce = {}  # (장소, 30분 칸) → 서울시 상권 현황(한산한·보통·바쁜·분주한), 결제 시각 기준
        self.weather = {}  # (장소, 30분 칸) → (기온, 강수) 서울시 날씨 시각 기준. 강수 «-»는 비·눈 없음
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
            if row.get("weather_time") and (row.get("temp") or row.get("precip")):
                w = stamp(row["weather_time"], "%Y-%m-%d %H:%M")
                # 한 30분 칸에 관측이 여럿이면 모두 남긴다(나중 값이 비 온 관측을 덮지 않게).
                self.weather.setdefault((place, w.replace(minute=30 * (w.minute // 30))), []).append((row.get("temp") or "", row.get("precip") or ""))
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
                if row.get("cmrcl_lvl"):
                    self.commerce[key] = row["cmrcl_lvl"]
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

    def night_weather(self, place, day):
        """그 밤 22:00~01:00 서울시 날씨 기록: 본 칸 수, 비·눈 온 칸 수, 기온 낮은·높은 값. 맥락 표시용(원인 아님)."""
        temps, wet, seen = [], 0, 0
        for t in times(day):
            obs = self.weather.get((place, t))
            if not obs:
                continue
            seen += 1
            if any(precip and precip.strip() not in ("-", "0", "0.0mm") for _, precip in obs):
                wet += 1   # 칸 안에서 한 번이라도 비·눈이면 그 칸은 비·눈
            for temp, _ in obs:
                try:
                    temps.append(float(temp))
                except ValueError:
                    continue   # 기온 빈칸(원자료 37행)은 기온 범위에서만 뺀다
        if not seen:
            return None
        return dict(seen=seen, wet=wet, low=min(temps) if temps else None, high=max(temps) if temps else None)
