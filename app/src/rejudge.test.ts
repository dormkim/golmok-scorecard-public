import { expect, it } from 'vitest'
import rules from '../../prep/rules.json'
import data from './data/scorecard.json'
import { defaults, rejudge, shownRatio } from './rejudge'

it('공식 문턱으로 모든 장소·밤의 기준선, 비교 횟수, 배수, 판정을 재현한다', () => {
  expect(defaults).toEqual({down: rules.down, up: rules.up, limit: 3})
  const nights = data.places.flatMap(place => place.nights.map(night => {
    const result = rejudge(night, place.nights, defaults)
    expect(result, place.name + ' ' + night.date).toEqual({metrics: night.metrics, label: night.label})
    return {...night, ...result}
  }))
  // 고정값은 12/13 밤까지(발표 카드 D09·D10 기준일)만 센다. 자료를 갱신해도 이 값은 그대로여야 한다(12/16 갱신 연습 때 바꿈).
  const fixed = nights.filter(n => n.date <= '2026-12-13')
  expect(fixed.length).toBe(480)
  expect(fixed.filter(n => n.metrics.population.status === '오름')).toHaveLength(7)
  const together = fixed.filter(n => n.label === '사람과 결제가 함께 늘어난 밤')
  expect(together).toHaveLength(2)
  expect(together.map(n => [n.date, n.metrics.population.ratio, n.metrics.payment.ratio])).toEqual(
    expect.arrayContaining([[1.56,1.47],[1.30,1.54]].map(pair => ['2026-12-12', ...pair])))
  expect(fixed.filter(n => n.label.startsWith('사람만 온 밤'))).toHaveLength(0)
  expect(fixed.reduce((count,n) => count + n.slots.filter(s => s.payment === '갱신 없음').length, 0)).toBe(474)
  expect(nights.length).toBe(data.meta.nights * data.places.length)
  expect(nights.reduce((count,n) => count + n.slots.filter(s => s.payment === '갱신 없음').length, 0)).toBe(data.meta.paymentUnchanged)
})

it('한 번만 비교해도 문턱은 반올림 전 배수에 적용하고, 화면 값은 판정과 어긋나지 않게 보인다', () => {
  const night = (date: string, population: number) => ({date,
    slots: Array.from({length:7}, () => ({population, payment:0}))})
  const today = night('2026-12-12', 9)
  const history = [night('2026-12-05', 8)]
  const single = {...defaults, limit:1 as const}
  expect(rejudge(today, history, defaults).metrics.population.ratio).toBeNull()
  expect(rejudge(today, history, single).metrics.population).toMatchObject({ratio:1.12, status:'비슷'})
  expect(rejudge(today, history, {...single, up:1.12}).metrics.population.status).toBe('오름')
  expect(rejudge(history[0], [night('2026-11-28', 9)], {...single, down:0.89}).metrics.population.status).toBe('내림')
  expect(rejudge(today, history, single).metrics.payment.status).toBe('기준이 0이라 비교 불가')
  // 12/16: 1.1981은 1.20으로 반올림돼 «오름»이 되던 값. 이제 «비슷»이고 1.198로 보인다
  expect(shownRatio(1.1981, 0.8333, 1.2)).toBe(1.198)
  expect(shownRatio(1.2, 0.8333, 1.2)).toBe(1.2)
  expect(shownRatio(1.4733, 0.8333, 1.2)).toBe(1.47)
  expect(shownRatio(0.834, 0.8333, 1.2)).toBe(0.834)
})

function sampleNight(date: string, population: number, payment: number | string) {
  return {date, slots: Array.from({length: 7}, () => ({population, payment}))}
}

it('밤 하나를 고르면 앞선 같은 요일 중 가장 최근 밤만 기준으로 쓴다', () => {
  const history = [
    sampleNight('2026-11-28', 30, 10),
    sampleNight('2026-12-11', 50, 10),
    sampleNight('2026-12-05', 10, 10),
  ]
  const result = rejudge(sampleNight('2026-12-12', 15, 10), history, {...defaults, limit: 1})
  expect(result.metrics.population).toMatchObject({nights: 1, used: 7, ratio: 1.5, status: '오름'})
})

it('사람이 늘고 결제가 0건인 밤에서 결제 칸을 없애면 후보 판정을 거둔다', () => {
  const history = ['2026-11-28', '2026-12-05'].map(date => sampleNight(date, 10, 5))
  const today = sampleNight('2026-12-12', 15, 0)
  expect(rejudge(today, history, defaults).label).toBe('사람만 온 밤(다음 행사 후보)')
  const withoutPayment = (night: typeof today) => ({
    ...night, slots: night.slots.map(slot => ({...slot, payment: '결제 자료 없음'})),
  })
  const result = rejudge(withoutPayment(today), history.map(withoutPayment), defaults)
  expect(result.metrics.payment).toMatchObject({ratio: null, used: 0, status: '결제 자료 없음'})
  expect(result.label).toBe('결제 자료 없음')
})
