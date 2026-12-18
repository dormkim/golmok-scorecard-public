import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Use } from './Use'
import data from './data/scorecard.json'

it('자료 받기 화면에 서울시·금융과 쓰는 법이 구현과 제안을 나눠 보인다', () => {
  const p = data.places[0]
  const html = renderToStaticMarkup(<Use featured={{ code: p.code, date: p.nights.at(-1)!.date }} words={{ up: '늘었음', same: '비슷', down: '줄었음', hold: '보류', none: '자료 없음' } as never}/>)
  expect(html).toContain('성적표가 쌓이면 — 서울시·금융과 함께 쓰는 법')
  expect(html).toContain('“구현” 말고는 우리가 서울시·금융에 내놓는 제안이에요.')
  expect(html).toContain('<h3>금융과</h3>')
  expect(html).not.toContain('검증 전')
  expect(html).toContain('가게 매출은 받지도 팔지도 않아요')
})

it('자료 받기 화면에 월별 보고서 초안 미리 보기와 전체 보기 링크가 있다', () => {
  const p = data.places[0]
  const html = renderToStaticMarkup(<Use featured={{ code: p.code, date: p.nights.at(-1)!.date }} words={{ up: '늘었음', same: '비슷', down: '줄었음', hold: '보류', none: '자료 없음' } as never}/>)
  expect(html).toContain('월별 실적 보고서 초안 미리 보기')
  expect(html).toContain(p.name + ' · ')
  expect(html).toContain('#/report?place=' + p.code)
})
