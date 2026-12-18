import { expect, it } from 'vitest'
import data from './data/scorecard.json'
import { seoulTime } from './live'
import { liveScore } from './livescore'
import { pctShort } from './App'

const time = '2026-12-17 22:30'
const people = { time, min: 1000, max: 1400 }
const nights = ['12-17','12-10','12-03','11-26','11-19'].map((day,i) => ({
  date: '2026-' + day,
  slots: [{ time: '22:30', population: [9999,1000,1000,1100,9000][i] },
    { time: '00:30', population: 1500 }]
}))

it('이번 밤을 빼고 최근 목요일 세 번의 가운데 값과 비교한다', () => {
  const score = liveScore(people, nights, seoulTime(time))
  expect(score).toMatchObject({ ratio: 1.2, verdict: '늘었음', count: 3 })
  expect(score.ratio !== null && pctShort(score.ratio)).toBe('+20%')
})
it('한 번으로는 판정하지 않는다', () => {
  expect(liveScore(people, nights.slice(0,2), seoulTime(time))).toMatchObject({ verdict: null, message: '비교할 밤 부족' })
})
it('두 시간 지난 값은 점수를 내지 않는다', () => {
  expect(liveScore(people, nights, seoulTime('2026-12-18 00:30'))).toMatchObject({ ratio: null, message: '서울시 값이 늦어요' })
})
it('금요일 00:30은 목요일 밤에 속한다', () => {
  const at = '2026-12-18 00:30'
  expect(liveScore({...people,time:at}, nights, seoulTime(at))).toMatchObject({ weekday: 4, slot: '00:30', ratio: 0.8 })
})
it('낮에는 안내만 한다', () => {
  const at = '2026-12-17 15:00'
  expect(liveScore({...people,time:at}, nights, seoulTime(at))).toMatchObject({ ratio: null, message: '밤 10시부터 점수를 매겨요' })
})
it('운영 자료 모든 장소에서 반올림 전 문턱을 따른다', () => {
  const [low,high] = data.meta.thresholds
  for (const place of data.places) {
    const history = place.nights.filter(n => new Date(n.date).getUTCDay() === 4)
      .map(n => n.slots.find(s => s.time === '22:30')?.population)
      .filter((v): v is number => typeof v === 'number').slice(0,3).sort((a,b)=>a-b)
    expect(history.length).toBeGreaterThanOrEqual(2)
    const base = history.length === 3 ? history[1] : (history[0]+history[1])/2
    for (const factor of [low-0.0001,low+0.0001,high-0.0001,high]) {
      const value = Math.round(base*factor)
      const raw = value/base
      const result = liveScore({time:'2026-12-24 22:30',min:value,max:value},place.nights,seoulTime('2026-12-24 22:30'))
      expect(result.verdict).toBe(raw >= high ? '늘었음' : raw <= low ? '줄었음' : '비슷')
    }
  }
})
