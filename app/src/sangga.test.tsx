import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import sangga from './data/sangga.json'
import data from './data/scorecard.json'
import { Sangga, SangkwonSales, foodLabel, nightShare } from './sangga'
import sangkwon from './data/sangkwon.json'

describe('이 골목 가게 구성', () => {
  it('24곳 모두 자료가 있고 음식점 수는 전체 이하, 업종 합은 음식점 이하', () => {
    for (const p of data.places) {
      const r = (sangga.places as Record<string, {all: number; food: number; byFood: Record<string, number>}>)[p.code]
      expect(r).toBeTruthy()
      expect(r.food).toBeLessThanOrEqual(r.all)
      expect(Object.values(r.byFood).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(r.food)
    }
  })
  it('화면 숫자가 자료와 같고 출처·한계를 붙인다', () => {
    const code = data.places[0].code
    const r = (sangga.places as Record<string, {all: number; food: number}>)[code]
    const html = renderToStaticMarkup(<Sangga code={code}/>)
    expect(html).toContain(r.all.toLocaleString('ko-KR') + '곳')
    expect(html).toContain('소상공인시장진흥공단 상가(상권)정보')
    expect(html).toContain('밤에 여는지는 알 수 없음')
  })
  it('비알코올 이름을 쉬운 말로', () => { expect(foodLabel('비알코올 ')).toBe('카페·음료') })
})

describe('밤 매출 흐름(서울시 상권분석서비스)', () => {
  it('24곳 모두 상권이 붙고, 밤 비중은 원자료로 다시 센 값과 같다', () => {
    const P = sangkwon.places as unknown as Record<string, {areas: unknown[]; sales: Record<string, Record<string, number>>}>
    for (const p of data.places) {
      const r = P[p.code]
      expect(r.areas.length).toBeGreaterThan(0)
      const q = r.sales['20262']
      const want = Math.round((q.TMZON_21_24_SELNG_AMT + q.TMZON_00_06_SELNG_AMT) / q.THSMON_SELNG_AMT * 1000) / 10
      expect(nightShare(q as never)).toBe(want)
    }
  })
  it('화면에 분기·출처·원인 아님을 붙인다', () => {
    const html = renderToStaticMarkup(<SangkwonSales code="POI004"/>)
    expect(html).toContain('2026년 2분기')
    expect(html).toContain('서울시 상권분석서비스')
    expect(html).toContain('원인은 말하지 않아요')
  })
})

it('500m 밖 다섯 곳은 안내만 보이고 나머지는 합산 범위를 밝힌다', () => {
  const hidden = []
  for (const [code,row] of Object.entries(sangkwon.places)) {
    const html = renderToStaticMarkup(<SangkwonSales code={code}/>)
    if (row.areas.every(a=>a.m>500)) {
      hidden.push(code)
      expect(html.replace(/<[^>]+>/g,'')).toContain('가게가 없다는 뜻은 아니에요'); expect(html).toMatch(/가장 가까운 구역은 “[^”]+”\(.+, [\d,]+m\)/)
    } else {
      expect(html).toContain('가까운 상권 '+row.areas.length+'곳을 더한 값이라 위 업소 수와 셈 범위가 달라요')
      expect(html).not.toContain('그래서 우리는')
    }
  }
  expect(hidden).toHaveLength(5)
})
