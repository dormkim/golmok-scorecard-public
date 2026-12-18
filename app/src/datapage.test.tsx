import { renderToStaticMarkup as render } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Screen } from './App'
import { DataPage } from './datapage'
import data from './data/scorecard.json'
import { defaults, rejudge } from './rejudge'

it('첫 화면에서 자료와 채점 기준으로 이동한다', () => {
  expect(render(<Screen hash="#/"/>)).toContain('href="#/data"')
  expect(render(<Screen hash="#/data"/>)).toContain('<h1>자료와 채점 기준</h1>')
})

it('수집 기록은 저장된 자료와 같다', () => {
  const html = render(<DataPage/>)
  const m = data.meta
  expect(html).toContain(m.first + ' ~ ' + m.last)
  for (const key of ['nights','slots','missing','missingPercent','paymentDuplicates','paymentUnchanged','paymentLate'] as const)
    expect(html).toContain(`data-stat="${key}">${m[key].toLocaleString('ko-KR')}<`)
})

const statuses = (settings: typeof defaults) => data.places.flatMap(p =>
  p.nights.map(n => rejudge(n, p.nights, settings).metrics.population.status))
const original = statuses(defaults)
for (const settings of [defaults, {up:1.1, down:0.95, limit:1 as const}]) {
  it(`같은 요일 최대 ${settings.limit}번으로 모든 칸과 분포, 변경 수를 계산한다`, () => {
    const html = render(<DataPage initial={settings}/>)
    const expected = statuses(settings)
    expect([...html.matchAll(/data-status="([^"]+)"/g)].map(m => m[1])).toEqual(expected)
    const counts = [...html.matchAll(/data-count="(\d+)"/g)].map(m => Number(m[1]))
    const judged = ['오름','비슷','내림'].map(s => expected.filter(v => v === s).length)
    expect(counts).toEqual([...judged, expected.length - judged.reduce((a,b) => a+b)])
    expect(counts.reduce((a,b) => a+b)).toBe(data.places.length * data.meta.nights)
    const changes = expected.filter((s,i) => s !== original[i]).length
    expect(html).toContain(`기준 v1과 달라진 판정 ${changes}개`)
    if (settings !== defaults) expect(changes).toBeGreaterThan(0)
  })
}

it('쓴 자료 전부 — 서울 열린데이터광장 포함, 출처 다섯 가지와 AI', () => {
  const html = render(<DataPage/>)
  expect(html).toContain('쓴 자료 전부')
  for (const s of ['서울시 실시간 도시데이터','서울시 문화행사 정보','서울시 상권분석서비스','소상공인시장진흥공단 상가(상권)정보','Gemini']) expect(html).toContain(s)
})

it('서울시 자료 빈칸 — 값은 심은 자료에서 센다', async () => {
  const { seoulGaps } = await import('./datapage')
  const sk = (await import('./data/sangkwon.json')).default as unknown as {places: Record<string, {areas: {m: number}[]}>}
  const far = Object.values(sk.places).filter(p => !p.areas.some(a => a.m <= 500)).length
  const g = seoulGaps()
  expect(g.far).toBe(far)
  expect(g.lastQuarter).toBe('2026년 2분기')
  const html = render(<DataPage/>)
  expect(html).toContain('서울시와 함께 풀 문제')
  expect(html.replace(/<!-- -->/g,'')).toContain(`${g.total}곳 가운데 ${far}곳은`)
})

it('받는 서버 구성 — 화면 숫자가 api/intake.mjs 실제 값과 같다', async () => {
  const { LIMITS } = await import('./datapage')
  const src = (await import('../../api/intake.mjs?raw')).default
  expect(src).toContain(`[...text].length > ${LIMITS.chars}`)
  expect(src).toContain(`[[browser, ${LIMITS.perMinute}], ['ip:' + ip, ${LIMITS.perPlace}]]`)
  expect((await import('../../api/kakao.mjs?raw')).default).toContain(`createIntake(undefined, undefined, undefined, ${LIMITS.kakaoAiSeconds * 1000})`)
  expect(src).toContain(`total >= ${LIMITS.total} || today >= ${LIMITS.perDay}`)
  expect(src).toContain(`count >= ${LIMITS.aiPerDay}`)
  expect(src).toContain(`timeout = ${LIMITS.aiSeconds * 1000}`)
  expect(render(<DataPage/>)).toContain('받는 서버 구성')
})
