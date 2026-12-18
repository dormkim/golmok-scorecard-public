// 시민용 «오늘 밤 어디 갈까»: 지난 같은 요일 밤들의 같은 시각 값으로 «보통 모습»을 보여 준다.
// 새 숫자를 만들지 않는다 — 서울시가 정한 혼잡도(가장 많이 나온 것)와 사람 수(가운데 값), 밤마다 센 «새벽 1시에 머무는 비율»의 가운데 값만.
// 밤 슬롯의 96%가 «여유»라(12/16 자료 3,696칸 중 3,551) 정도만으로는 고를 수 없어, 기본 정렬은 서울시 상권 현황(자기 최근 4주 평균 대비 결제 금액 단계, 매뉴얼 V8.5 38~39쪽) 순.
export const LEVELS = ['여유', '보통', '약간 붐빔', '붐빔']
export const SLOTS = ['22:00', '22:30', '23:00', '23:30', '00:00', '00:30', '01:00']
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const COMMERCE = ['한산한', '보통', '바쁜', '분주한']
// allday[장소][달력 요일][HH:MM] = [사람 가운데 값, 사람 값 수, 혼잡도, 그 횟수, 혼잡도 값 수, 상권 현황, 그 횟수, 현황 값 수] (prep/allday.py)
export type Allday = Record<string, Record<string, Record<string, (number | string | null)[]>>>

type Slot = { time: string; population: number | string | null; congestion?: string | null }
type PlaceLike = { code: string; name: string; nights: { date: string; slots: Slot[] }[] }
export type TonightRow = {
  code: string; name: string
  level: string | null; levelCount: number; seen: number; nights: number
  people: number | null; lastPeople: number | null; stay: number | null; stayNights: number; lastDate: string | null
  commerce: string | null; commerceCount: number; commerceSeen: number
}
export type Order = 'shops' | 'late' | 'quiet'

export const weekdayOf = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay()

/** 서울 시각으로 «오늘 밤»의 요일과 시각. 새벽 3시 전이면 전날 밤, 밤 10시 전이면 22:00, 새벽 1시~3시는 01:00. */
export function tonightNow(now: Date): { weekday: number; time: string } {
  const seoul = new Date(now.getTime() + 9 * 3600_000)
  const h = seoul.getUTCHours(), m = seoul.getUTCMinutes()
  const night = new Date(seoul.getTime() - (h < 3 ? 24 * 3600_000 : 0))
  const weekday = night.getUTCDay()
  if (h >= 3 && h < 22) return { weekday, time: '22:00' }
  if (h >= 1 && h < 3) return { weekday, time: '01:00' }
  return { weekday, time: String(h).padStart(2, '0') + ':' + (m < 30 ? '00' : '30') }
}

function median(values: number[]) {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b), mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** 밤 칸의 달력 요일: 자정 넘은 칸(00:00~01:00)은 다음 날 요일. */
export const calendarDay = (weekday: number, time: string) => time < '03:00' ? (weekday + 1) % 7 : weekday

export function tonight(places: PlaceLike[], weekday: number, time: string, order: Order = 'shops', allday: Allday = {}): TonightRow[] {
  const rows = places.map(p => {
    const same = p.nights.filter(n => weekdayOf(n.date) === weekday)
    const at = (t: string) => same.map(n => n.slots.find(s => s.time === t)).filter((s): s is Slot => Boolean(s))
    const here = at(time)
    const levels = here.map(s => s.congestion).filter((c): c is string => typeof c === 'string' && LEVELS.includes(c))
    const counts = LEVELS.map(l => levels.filter(c => c === l).length)
    const top = Math.max(0, ...counts)
    // 가장 많이 나온 정도. 같은 횟수면 더 붐비는 쪽을 보여 준다(한산하다고 잘못 보내지 않게).
    const level = top ? LEVELS[counts.lastIndexOf(top)] : null
    const nums = (list: Slot[]) => list.map(s => s.population).filter((v): v is number => typeof v === 'number')
    const people = median(nums(here)), lastPeople = median(nums(at('01:00')))
    // 머무는 비율은 밤마다 (새벽 1시 ÷ 고른 시각)을 구해, 두 값이 다 있는 밤만으로 가운데 값을 쓴다(12/17 change-verifier: 가운데 값끼리 나누면 실제 밤들과 어긋남).
    const ratios = same.map(n => [n.slots.find(s => s.time === time)?.population, n.slots.find(s => s.time === '01:00')?.population])
      .filter((v): v is [number, number] => typeof v[0] === 'number' && v[0] > 0 && typeof v[1] === 'number')
      .map(([a, b]) => b / a)
    const stayRatio = median(ratios)
    return {
      code: p.code, name: p.name, level, levelCount: top, seen: levels.length, nights: same.length,
      people, lastPeople, stay: stayRatio === null ? null : Math.round(stayRatio * 100), stayNights: ratios.length,
      ...(() => { const v = allday[p.code]?.[String(calendarDay(weekday, time))]?.[time]
        return { commerce: typeof v?.[5] === 'string' ? v[5] : null, commerceCount: Number(v?.[6] ?? 0), commerceSeen: Number(v?.[7] ?? 0) } })(),
      lastDate: same.map(n => n.date).sort().at(-1) ?? null,
    }
  })
  // 값이 없는 곳은 늘 맨 뒤. 같으면 가나다순.
  // 평소보다 바쁜 곳: 서울시 상권 현황 순(같으면 늦게까지 머무는 곳 먼저). 값이 없는 곳은 맨 뒤.
  const key = (r: TonightRow) => order === 'shops' ? (r.commerce === null ? null : COMMERCE.indexOf(r.commerce) * 1000 + (r.stay ?? 0))
    : order === 'late' ? r.stay : r.people === null ? null : -r.people
  return rows.sort((a, b) => {
    const x = key(a), y = key(b)
    if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0) || a.name.localeCompare(b.name, 'ko')
    return y - x || a.name.localeCompare(b.name, 'ko')
  })
}
