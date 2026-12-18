import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Screen } from './App'
import data from './data/scorecard.json'
import { monthlyReport } from './report'

const place = data.places.find(p => p.nights.some(n => n.metrics.population.status === '오름'))!
const up = place.nights.find(n => n.metrics.population.status === '오름')!
const month = up.date.slice(0,7)

it('선택한 달의 판정과 숫자가 없는 칸을 원자료와 대조한다', () => {
  const nights = place.nights.filter(n => n.date.startsWith(month))
  const {markdown, rows} = monthlyReport(place, month, '갱신 실패')
  expect(rows[0][1]).toBe(nights.filter(n => n.metrics.population.status === '오름').length+'밤')
  expect(rows.slice(0,5).reduce((sum,row) => sum+parseInt(row[1]),0)).toBe(nights.length)
  expect(rows[6][1]).toBe(nights.filter(n => n.metrics.payment.ratio != null).length+"밤")
  expect(markdown).toContain(up.date+' · 평소의 '+up.metrics.population.ratio+'배')
  expect(markdown).toContain(nights.map(n => n.slots).flat().filter(s => typeof s.payment !== 'number').length+'칸')
  expect(markdown).toContain('갱신 실패')
  expect(markdown).toContain('원인을 뜻하지 않아요')
})
it('해 본 일은 같은 장소와 달만 붙인다', () => {
  const row = {place:place.name,date:up.date,kind:'행사',timeLabel:null}
  const {markdown} = monthlyReport(place, month, [row,{...row,place:'다른 곳',kind:'할인'},{...row,date:null,kind:'공연'}])
  expect(markdown).toContain('행사')
  expect(markdown).not.toMatch(/할인|공연/)
})
it('운영실과 상인회 루틴에서 보고서를 연다', () => {
  const render = (hash:string) => renderToStaticMarkup(<Screen hash={hash}/>)
  for (const hash of ['#/hub','#/use']) expect(render(hash)).toContain('href="#/report"')
  const html = render('#/report?place='+place.code+'&month='+month)
  expect(html).toContain(place.name+' · '+month)
  expect(html).toContain('복사')
  expect(html).toContain('인쇄')
})
