import json
from collections import defaultdict
from datetime import timedelta
from statistics import mean, median

from .nights import ROOT, DAY, HALF, midpoint, stamp, times

MIN_NIGHTS, MAX_NIGHTS = 2, 3
RULES = json.loads((ROOT / "prep/rules.json").read_text(encoding="utf-8"))


def compared_days(day, history):
    """비교에 쓰는 앞선 같은 요일 밤(값 4개 이상, 최근 것부터 MAX_NIGHTS개)의 날짜."""
    return [d for d, values in sorted(history.items(), reverse=True)
            if d < day and d.weekday() == day.weekday()
            and sum(v is not None for v in values) >= 4][:MAX_NIGHTS]


def baseline(day, history):
    eligible = [history[d] for d in compared_days(day, history)]
    result = []
    for i in range(7):
        values = [night[i] for night in eligible if night[i] is not None]
        result.append(median(values) if len(values) >= MIN_NIGHTS else None)
    return [result, len(eligible)]


def compare(value, reference):
    if value is None:
        return None, "수집 없음"
    if reference is None:
        return None, "비교할 밤 부족"
    if reference == 0:
        return None, "기준이 0이라 비교 불가"
    raw = value / reference
    low, high = thresholds()
    status = "오름" if raw >= high else "내림" if raw <= low else "비슷"
    return shown_ratio(raw, low, high), status


def shown_ratio(raw, low, high):
    """판정은 반올림 전 값으로 한다(1.1981이 1.20으로 보여 «오름»이 되는 일을 막는다).
    화면 값은 소수 둘째 자리, 반올림하면 판정과 어긋나 보일 때만 자리를 늘린다."""
    for digits in range(2, 7):
        shown = round(raw, digits)
        if (shown >= high) == (raw >= high) and (shown <= low) == (raw <= low):
            return shown
    return raw


def thresholds():
    return RULES["down"], RULES["up"]


def night_label(people, pay, covered):
    if not covered:
        return "결제 자료 없음"
    for name, status in (("인구", people), ("결제", pay)):
        if status.startswith("판단 보류"):
            return f"{name} {status}"
    if "비교할 밤 부족" in (people, pay):
        return "비교할 밤 부족"
    if people == "오름" and pay in ("비슷", "내림"):
        return "사람만 온 밤(다음 행사 후보)"
    if people == pay == "오름":
        return "사람과 결제가 함께 늘어난 밤"
    return f"사람 {people} · 결제 {pay}"


def night_metric(day, values, history):
    expected, nights = baseline(day, history)
    days = [d.isoformat() for d in compared_days(day, history)]
    pairs = [(a, b) for a, b in zip(values, expected) if a is not None and b is not None]
    count = sum(v is not None for v in values)
    if count < 4:
        ratio, status = None, f"판단 보류(7번 중 {count}번)"
    elif nights < MIN_NIGHTS:
        ratio, status = None, "비교할 밤 부족"
    elif len(pairs) < 4:
        ratio, status = None, "비교할 값 부족"
    else:
        ratio, status = compare(sum(a for a, _ in pairs), sum(b for _, b in pairs))
    history[day] = values
    return dict(baseline=expected, nights=nights, count=count, used=len(pairs), ratio=ratio, status=status, days=days)


def forecast(snap, place, target):
    issue = target.replace(hour=15, minute=0)
    if issue > target:
        issue -= DAY
    for offset in (0, -1, 1):
        actual_issue = issue + offset*HALF
        row = snap.files.get((place, actual_issue))
        if row is None:
            continue
        for item in filter(None, row["fcst"].split(";")):
            when, bounds = item.split("=")
            if when == target.strftime("%Y-%m-%d %H:%M"):
                return midpoint(*bounds.split("/")), actual_issue.strftime("%H:%M")
        break
    return None, None


def actual(snap, place, target, legacy):
    if legacy:
        # 수집이 데이터보다 30분 늦다. 동거리면 앞 파일을 먼저 쓴다.
        for offset in (1, 0, 2):
            row = snap.files.get((place, target + offset*HALF))
            if row and row["pmin"] and row["pmax"]:
                return midpoint(row["pmin"], row["pmax"])
        return None
    observation = snap.population.get((place, target))
    return observation[1] if observation else None


def forecast_slots(snap, place, day, lag=1, legacy=False):
    result = []
    for t in times(day)[::2]:
        city, issue = forecast(snap, place, t)
        observed = actual(snap, place, t, legacy)
        prior = actual(snap, place, t-lag*DAY, legacy)
        result.append(dict(time=t.strftime("%H:%M"), issue=issue, city=city,
                           actual=observed, prior=prior))
    return result


def errors(slots):
    return [(abs(s["city"]-s["actual"])/s["actual"]*100,
             abs(s["prior"]-s["actual"])/s["actual"]*100)
            for s in slots if s["actual"] and s["city"] is not None and s["prior"] is not None]


def forecast_errors(snap, days, legacy=False):
    pairs = [pair for d in days for p in snap.names
             for pair in errors(forecast_slots(snap, p, d, legacy=legacy))]
    if not pairs:
        return 0, None, None
    return len(pairs), *(mean(column) for column in zip(*pairs))


def payment_medians(rows, days):
    samples = defaultdict(list)
    for row in rows:
        t = stamp(row["file_ts"], "%Y%m%d_%H%M")
        if (t - timedelta(hours=12)).date() not in days or t.hour not in (22, 23, 0, 1):
            continue
        if row["parse"] == "ok" and row["pmin"] and row["pmax"] and row["pay_cnt"]:
            pop = midpoint(row["pmin"], row["pmax"])
            if pop:
                samples[row["place"]].append(int(row["pay_cnt"])*1000/pop)
    return {place: median(values) for place, values in samples.items()}
