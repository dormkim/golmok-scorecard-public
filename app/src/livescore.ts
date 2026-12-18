import { clock, isStale, seoulTime, type LivePeople } from './live'
import { defaults, shownRatio } from './rejudge'
import { tonightNow, weekdayOf } from './tonight'

type History = { date: string; slots: { time: string; population: number | string | null }[] }
type Observation = Pick<LivePeople, 'time' | 'min' | 'max'>

export function liveScore(people: Observation | null | undefined, nights: History[], now: Date) {
  const at = clock(people?.time ?? null)
  const unavailable = (message: string, value: number | null = null) =>
    ({ at, value, message, ratio: null, verdict: null } as const)
  if (!people?.time || !at || people.min == null || people.max == null ||
      !Number.isFinite(people.min) || !Number.isFinite(people.max)) {
    return unavailable('지금 값을 받지 못했어요')
  }
  if (isStale(people.time, now)) return unavailable('서울시 값이 늦어요')
  const value = (people.min + people.max) / 2
  if (at > '01:00' && at < '22:00') return unavailable('밤 10시부터 점수를 매겨요', value)

  const observed = seoulTime(people.time)
  const { weekday, time: slot } = tonightNow(observed)
  // 이 시간대의 서울 밤 날짜는 관측 순간의 UTC 날짜와 같다.
  const date = observed.toISOString().slice(0, 10)
  const values = nights.filter(n => n.date < date && weekdayOf(n.date) === weekday)
    .sort((a,b) => b.date.localeCompare(a.date))
    .map(n => n.slots.find(s => s.time === slot)?.population)
    .filter((v): v is number => typeof v === 'number')
    .slice(0, defaults.limit).sort((a,b) => a-b)
  if (values.length < 2) return unavailable('비교할 밤 부족', value)
  const base = values.length === 3 ? values[1] : (values[0] + values[1]) / 2
  if (!base) return unavailable('평소가 0명이라 비교할 수 없어요', value)
  const raw = value / base
  const verdict = raw >= defaults.up ? '늘었음' : raw <= defaults.down ? '줄었음' : '비슷'
  return { at, value, weekday, slot, count: values.length, verdict, message: null,
    ratio: shownRatio(raw, defaults.down, defaults.up) } as const
}
