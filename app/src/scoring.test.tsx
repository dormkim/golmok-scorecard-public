import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import data from './data/scorecard.json'
import { defaults, rejudge } from './rejudge'
import { Scoring } from './scoring'
import { Screen } from './App'

const place = data.places.find(p => p.code === 'POI009')!
const night = place.nights.find(n => n.date === '2026-12-12')!

it('첫 화면에서 광화문·덕수궁 12/12 채점을 펼쳐 비교한 두 밤과 배수를 본다', () => {
  const home = renderToStaticMarkup(<Screen hash="#/"/>)
  const link = home.match(/href="([^"]+)">점수 매기는 법/)![1].replaceAll('&amp;', '&')
  const html = renderToStaticMarkup(<Screen hash={link}/>)
  expect(html).toContain('광화문·덕수궁')
  expect(html).toMatch(/<details[^>]*open=""/)
  expect(html).toContain('1.56배')
  expect(html).toContain('비교한 밤 2번')
  for (const date of night.compared) expect(html).toContain(date)
})

it('모든 장소와 밤의 두 지표를 원자료 및 재판정과 대조한다', () => {
  for (const p of data.places) for (const n of p.nights) {
    const html = renderToStaticMarkup(<Scoring night={n} nights={p.nights} settings={defaults}/>)
    const result = rejudge(n,p.nights,defaults)
    for (const key of ['population','payment'] as const) {
      const m = result.metrics[key]
      expect(m).toEqual(n.metrics[key])
      const part = html.split('data-metric="'+key+'"')[1].split('</section>')[0]
      const label = m.status === '오름' ? '늘었음' : m.status === '내림' ? '줄었음' : m.status
      expect(part).toContain(label)
      if (m.status === '결제 자료 없음') {
        expect(part).not.toContain('<table')
        continue
      }
      const dates = [...part.matchAll(/datetime="([^"]+)"/gi)].map(x => x[1])
      expect(dates).toHaveLength(m.nights)
      if (key === 'population') expect(dates).toEqual(n.compared)
      const rows = [n,...dates.map(d => p.nights.find(x => x.date === d)!)]
      const cells = [...part.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(x => x[1])
      expect(cells).toEqual(n.slots.flatMap((_,i) => [...rows.map(r => r.slots[i][key]),m.baseline[i]]
        .map(v => v?.toLocaleString('ko-KR') ?? '–')))
      if (m.ratio === null) expect(part).not.toMatch(/\d배/)
      else {
        expect(part).toContain(m.ratio+'배')
        expect(part).toContain('aria-current="true">'+label)
      }
    }
  }
})

it('세 칸만 있으면 보류하고 선택한 기준을 표시한다', () => {
  const sparse = {...night,slots:night.slots.map((s,i) => i<3?s:{...s,population:null,payment:null})}
  const html = renderToStaticMarkup(<Scoring night={sparse} nights={place.nights} settings={{...defaults,down:0.7,up:1.5}}/>)
  expect(html).toContain('판단 보류(7번 중 3번)')
  expect(html).not.toMatch(/\d배/)
  expect(html).toContain('0.7 이하')
  expect(html).toContain('1.5 이상')
})
