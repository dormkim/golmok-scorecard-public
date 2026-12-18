"""하루 종일 «평소 모습»: 장소 × 요일 × 30분 칸마다, 모은 날들의 사람 수 가운데 값과
서울시가 매긴 붐비는 정도·상권 현황 가운데 가장 많이 나온 것. 새 숫자를 만들지 않는다.
요일은 그 칸의 달력 요일(0=일 … 6=토, 앱 getUTCDay와 같음)."""
from collections import Counter, defaultdict
from statistics import median

CONGEST = ["여유", "보통", "약간 붐빔", "붐빔"]
COMMERCE = ["한산한", "보통", "바쁜", "분주한"]


def mode(values, order):
    """가장 많이 나온 값과 그 횟수. 같은 횟수면 더 바쁜·붐비는 쪽(한산하다고 잘못 보내지 않게)."""
    counts = Counter(v for v in values if v in order)
    if not counts:
        return None, 0
    top = max(counts.values())
    return max((v for v, c in counts.items() if c == top), key=order.index), top


def allday(snap):
    people = defaultdict(list)
    congest = defaultdict(list)
    commerce = defaultdict(list)
    for (place, t), (_, population, level) in snap.population.items():
        key = place, (t.weekday() + 1) % 7, t.strftime("%H:%M")
        people[key].append(population)
        congest[key].append(level)
    for (place, t), level in snap.commerce.items():
        commerce[place, (t.weekday() + 1) % 7, t.strftime("%H:%M")].append(level)
    out = {}
    for key in sorted(set(people) | set(commerce)):
        place, weekday, slot = key
        c, cn = mode(congest.get(key, []), CONGEST)
        s, sn = mode(commerce.get(key, []), COMMERCE)
        values = people.get(key, [])
        out.setdefault(place, {}).setdefault(str(weekday), {})[slot] = [
            median(values) if values else None, len(values), c, cn, len(congest.get(key, [])), s, sn, len(commerce.get(key, []))]
    return out
