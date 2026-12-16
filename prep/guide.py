import csv
from collections import defaultdict
from statistics import median

from .nights import ROOT, times, HALF
from .score import MIN_NIGHTS, MAX_NIGHTS

LEVELS = ["여유", "보통", "약간 붐빔", "붐빔"]


def guide_data(snap, days):
    neighbors_by_venue = defaultdict(list)
    with (ROOT / "prep/neighbors.tsv").open(encoding="utf-8") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            neighbors_by_venue[row["venue"]].append(row["neighbor"])
    schedule = {}
    history = defaultdict(list)
    for day in sorted(days):
        evening = {}
        for index in range(-2, 7):
            target = times(day)[0] + index * HALF
            venues = {}
            for venue, neighbors in neighbors_by_venue.items():
                rows = []
                for code in neighbors:
                    key = code, target
                    _, people, level = snap.population.get(key, (None, None, None))
                    eligible = history[code, day.weekday()][-MAX_NIGHTS:]
                    prior = [snap.payments[code, t] for start in eligible
                             if (code, t := start + index * HALF) in snap.payments]
                    rows.append(dict(code=code, people=people, level=level,
                                     pay=snap.payments.get(key), late=key in snap.late,
                                     typical=median(prior) if len(prior) >= MIN_NIGHTS else None,
                                     populationTime=snap.population_times.get(key),
                                     paymentTime=snap.payment_times.get(key)))
                rows.sort(key=lambda r: (LEVELS.index(r["level"]) if r["level"] in LEVELS else 4,
                                         -(r["pay"] if r["pay"] is not None else -1)))
                row = snap.files.get((venue, target + HALF), {})
                events = [event.split("@")[0] for event in row.get("events", "").split("|") if event]
                venues[venue] = dict(rows=rows, events=events)
            evening[target.strftime("%H:%M")] = venues
        schedule[day.isoformat()] = evening
        for code in {code for codes in neighbors_by_venue.values() for code in codes}:
            slots = times(day)
            if sum((code, t) in snap.payments for t in slots) >= 4:
                history[code, day.weekday()].append(slots[0])
    return dict(venues=list(neighbors_by_venue), schedule=schedule)
