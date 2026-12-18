import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { OpsBoard, placeLeaders } from './ops'
import data from './data/scorecard.json'

it('골목 순위는 최근 14밤 판정에서 늘었음 비율이 높은 순이고 원자료와 같다', () => {
  const top = placeLeaders()
  const all = data.places.filter(x => x.nights.slice(0, 14).some(n => n.metrics.population.status === '오름'))
  expect(top.length).toBe(all.length)
  for (const p of top) {
    const src = data.places.find(x => x.code === p.code)!.nights.slice(0, 14).map(n => n.metrics.population)
    expect(p.up).toBe(src.filter(m => m.status === '오름').length)
    expect(p.judged).toBe(src.filter(m => ['오름', '비슷', '내림'].includes(m.status as string)).length)
  }
  for (let i = 1; i < top.length; i++) expect(top[i - 1].up / top[i - 1].judged).toBeGreaterThanOrEqual(top[i].up / top[i].judged)
})

it('운영 현황은 받은 기록 묶음을 보여 주고, 실패는 숨기지 않는다', () => {
  const stats = { byPlace: [['잠실역', 3]], byKind: [['공연', 2]], byStatus: [['보류', 2]], byAsk: [['몇 시까지 여셨어요?', 1]], senders: 2, byDay: [['2026-12-19', 3]] } as never
  const html = renderToStaticMarkup(<OpsBoard records={{ total: 3, today: 3, recent: [], stats }}/>)
  expect(html).toContain('받은 기록 3건')
  expect(html).toContain('보낸 사람 2명')
  expect(html).toContain('몇 시까지 여셨어요?')
  expect(renderToStaticMarkup(<OpsBoard failed/>)).toContain('갱신 실패')
})

it('아침 발행 기록은 밤마다 한 통이고, 늘어난 곳 수가 원자료와 같으며 보냈다고 쓰지 않는다', async () => {
  const { morningLog } = await import('./ops')
  const log = morningLog()
  expect(log.length).toBe(7)
  for (const m of log) {
    const nights = data.places.flatMap(p => p.nights.filter(n => n.date === m.date))
    expect(m.up).toBe(nights.filter(n => n.metrics.population.status === '오름').length)
  }
  expect(log[0].date > log[1].date).toBe(true)
  const html = renderToStaticMarkup(<OpsBoard failed/>)
  expect(html).toContain('아침 발행 기록')
  expect(html).toContain('카톡 자동 발송은 알림톡 승인 뒤예요(계획)')
  expect(html).not.toContain('보냈어요')
})
