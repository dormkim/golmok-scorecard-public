import { describe, expect, it } from 'vitest'
import data from './data/scorecard.json'
import { LEVELS, calendarDay, tonight, tonightNow, weekdayOf, type Allday } from './tonight'

const at = (iso: string) => tonightNow(new Date(iso))
describe('오늘 밤 시각 (서울)', () => {
  it.each([
    ['2026-12-19T05:00:00Z', 6, '22:00'],   // 토 14:00 → 그날 밤 22:00
    ['2026-12-19T12:59:00Z', 6, '22:00'],   // 토 21:59
    ['2026-12-19T16:00:00Z', 6, '01:00'],   // 일 01:00
    ['2026-12-19T17:59:00Z', 6, '01:00'],   // 일 02:59 → 아직 토요일 밤
    ['2026-12-19T13:10:00Z', 6, '22:00'],   // 토 22:10
    ['2026-12-19T13:45:00Z', 6, '22:30'],   // 토 22:45
    ['2026-12-19T15:59:00Z', 6, '00:30'],   // 일 00:59 → 토요일 밤
    ['2026-12-19T17:30:00Z', 6, '01:00'],   // 일 02:30 → 토요일 밤 01:00
    ['2026-12-19T18:00:00Z', 0, '22:00'],   // 일 03:00 → 일요일 밤
  ])('%s', (iso, weekday, time) => expect(at(iso)).toEqual({ weekday, time }))
})

const mk = (date: string, level: string | null, pop: number | string, last: number | string) => ({
  date, slots: [{ time: '22:00', congestion: level, population: pop }, { time: '01:00', congestion: '여유', population: last }],
})
describe('보통 모습 계산', () => {
  const sat = ['2026-11-28', '2026-12-05', '2026-12-12']
  const places = [
    { code: 'A', name: '가', nights: sat.map((d, i) => mk(d, ['붐빔', '여유', '붐빔'][i], [300, 100, 500][i], [30, 10, 50][i])) },
    { code: 'B', name: '나', nights: sat.map((d, i) => mk(d, ['여유', '보통', '갱신 없음'][i], [10, 20, '수집 없음'][i], [8, 12, 9][i])) },
    { code: 'C', name: '다', nights: [mk('2026-12-07', '여유', 5, 5)] },   // 월요일만
  ]
  const rows = tonight(places, 6, '22:00', 'late')
  it('같은 요일 밤만 쓰고, 가장 많이 나온 정도와 가운데 사람 수, 새벽 1시에 머무는 비율', () => {
    const a = rows.find(r => r.code === 'A')!
    expect([a.level, a.levelCount, a.nights, a.people, a.lastPeople, a.stay, a.lastDate]).toEqual(['붐빔', 2, 3, 300, 30, 10, '2026-12-12'])
  })
  it('같은 횟수면 더 붐비는 쪽, 숫자 아닌 값은 빼고 센다', () => {
    const b = rows.find(r => r.code === 'B')!
    // 머무는 비율은 두 값이 다 있는 밤만: 8/10=0.8, 12/20=0.6 → 가운데 0.7
    expect([b.level, b.levelCount, b.seen, b.people, b.stay, b.stayNights]).toEqual(['보통', 1, 2, 15, 70, 2])
  })
  it('머무는 비율은 밤마다 구한 비율의 가운데 값(가운데 값끼리 나누지 않는다)', () => {
    const d = ['2026-11-28', '2026-12-05', '2026-12-12']
    const q = [{ code: 'T', name: '뚝', nights: d.map((x, i) => mk(x, '여유', [2250, 1750, 1750][i], [1750, 1250, 1750][i])) }]
    const r = tonight(q, 6, '22:00', 'late')[0]
    expect(r.stay).toBe(78)   // 밤마다 78%·71%·100% → 78 (가운데 값끼리면 100)
  })
  it('사람 수 0인 밤은 비율에서 빼고, 다른 밤 값으로 낸다', () => {
    const q = [{ code: 'Z', name: '영', nights: [mk('2026-11-28', '여유', 0, 5), mk('2026-12-05', '여유', 10, 5)] }]
    expect(tonight(q, 6, '22:00', 'late')[0].stay).toBe(50)
  })
  it('정렬: 늦게까지 머무는 곳·한산한 곳, 값 없는 곳은 늘 맨 뒤', () => {
    expect(rows.map(r => r.code)).toEqual(['B', 'A', 'C'])
    expect(rows[2].people).toBeNull()
    expect(tonight(places, 6, '22:00', 'quiet').map(r => r.code)).toEqual(['B', 'A', 'C'])
  })
  it('실제 자료: 요일마다 24곳 모두 정도가 나오고, 정도는 서울시 네 단계 안', () => {
    for (let w = 0; w < 7; w++) {
      const real = tonight(data.places, w, '23:00', 'shops', data.allday as Allday)
      expect(real).toHaveLength(data.places.length)
      for (const r of real) {
        expect(r.nights).toBe(data.places[0].nights.filter(n => weekdayOf(n.date) === w).length)
        if (r.level !== null) expect(LEVELS).toContain(r.level)
      }
    }
  })
})

describe('평소보다 바쁜 곳(서울시 상권 현황)', () => {
  const night = (date: string) => ({ date, slots: [{ time: '22:00', congestion: '여유', population: 10 }, { time: '00:00', congestion: '여유', population: 10 }, { time: '01:00', congestion: '여유', population: 5 }] })
  const places = ['A', 'B', 'C'].map(code => ({ code, name: code, nights: [night('2026-12-12')] }))
  const allday: Allday = {
    A: { '6': { '22:00': [10, 1, '여유', 1, 1, '보통', 1, 1] } },
    B: { '6': { '22:00': [10, 1, '여유', 1, 1, '분주한', 2, 3] }, '0': { '00:00': [10, 1, '여유', 1, 1, '한산한', 1, 1] } },
  }
  it('기본은 상권 현황 순, 값 없는 곳은 맨 뒤, 횟수도 옮긴다', () => {
    const rows = tonight(places, 6, '22:00', 'shops', allday)
    expect(rows.map(r => r.code)).toEqual(['B', 'A', 'C'])
    expect([rows[0].commerce, rows[0].commerceCount, rows[0].commerceSeen]).toEqual(['분주한', 2, 3])
    expect(rows[2].commerce).toBeNull()
  })
  it('자정 넘은 칸은 다음 날 달력 요일 값을 쓴다', () => {
    expect(calendarDay(6, '00:00')).toBe(0)
    expect(calendarDay(6, '23:30')).toBe(6)
    expect(tonight(places, 6, '00:00', 'shops', allday).find(r => r.code === 'B')!.commerce).toBe('한산한')
  })
  it('실제 자료: 상권 현황은 서울시 네 단계 안이고, 토요일 22:00에 둘 이상 단계가 나온다', () => {
    const rows = tonight(data.places, 6, '22:00', 'shops', data.allday as Allday)
    const seen = new Set(rows.map(r => r.commerce).filter(Boolean))
    for (const c of seen) expect(['한산한', '보통', '바쁜', '분주한']).toContain(c)
    expect(seen.size).toBeGreaterThan(1)
  })
})
