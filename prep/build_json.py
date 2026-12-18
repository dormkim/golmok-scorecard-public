import json
from statistics import mean

from .nights import DAY, ROOT, Snapshot, read_rows, times
from .score import RULES, forecast_slots, night_metric, night_label, thresholds
from .guide import guide_data
from .culture import culture_data
from .allday import allday


def build(snap):
    first, last = min(snap.timestamps), max(snap.timestamps)
    day = first.date()
    if first.hour < 2:
        day -= DAY
    days = []
    while times(day)[0] <= last:
        days.append(day)
        day += DAY
    places = []
    missing = 0
    for code, name in sorted(snap.names.items(), key=lambda item: item[1]):
        nights = []
        history = {metric: {} for metric in ("population", "payment")}
        for day in days:
            slots = snap.slots(code, day)
            missing += sum(s["population"] == "수집 없음" for s in slots)
            metrics = {}
            for metric in history:
                values = [s[metric] if isinstance(s[metric], (float, int)) else None for s in slots]
                metrics[metric] = night_metric(day, values, history[metric])
            compared = metrics["population"].pop("days")  # 날씨 맥락용: 사람 수 비교에 쓴 앞선 같은 요일 밤
            metrics["payment"].pop("days")
            people = metrics["population"]["status"]
            payment = metrics["payment"]
            covered = code in snap.payment_places
            label = night_label(people, payment["status"], covered)
            if not covered:
                payment.update(status="결제 자료 없음", ratio=None)
            predictions = forecast_slots(snap, code, day, lag=7)
            averages = []
            for method in ("city", "prior"):
                deviations = [abs(p[method]-p["actual"])/p["actual"]*100 for p in predictions
                              if p["actual"] and p[method] is not None]
                averages.append(round(mean(deviations), 2) if deviations else None)
            nights.append(dict(date=day.isoformat(), slots=slots, metrics=metrics, label=label,
                               forecast=predictions, error=averages, weather=snap.night_weather(code, day),
                               compared=compared))
        places.append(dict(code=code, name=name, nights=nights[::-1]))
    source = "서울 열린데이터광장 서울시 실시간 도시데이터"
    limit = "결제는 한 카드사 건수라 매출액이 아닙니다."
    total = sum(len(n["slots"]) for p in places for n in p["nights"])
    unchanged = sum(slot["payment"] == "갱신 없음" for place in places
                    for night in place["nights"] for slot in night["slots"])
    return dict(guide=dict(guide_data(snap, days), culture=culture_data()), meta=dict(nights=len(days), slots=total, paymentUnchanged=unchanged, thresholds=thresholds(), first=str(first)[:16], last=str(last)[:16], missing=missing,
                          missingPercent=round(100 * missing / total, 1) if total else None,
                          populationDiscarded=snap.population_discarded, paymentDuplicates=snap.payment_duplicates,
                          paymentLate=snap.payment_late, labels=RULES["labels"], skipped=snap.skipped, source=source, limit=limit,
                          citation=f"출처 {source} · {first:%Y.%m.%d} ~ {last:%Y.%m.%d} · "
                                   f"30분 간격 · {len(places)}곳 · {limit}"), places=places,
                allday=allday(snap))


if __name__ == "__main__":
    output = ROOT / "app/src/data/scorecard.json"
    data = build(Snapshot(read_rows()))
    content = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    if len(content) > 2_000_000:
        raise ValueError(f"scorecard.json 크기 초과 ({len(content)}바이트)")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(content)
    print(f"{output.name} {len(content):,}바이트 · {data['meta']['last']} KST")
