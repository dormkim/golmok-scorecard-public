import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import data from './data/scorecard.json'
import script from './data/week_script.json'
import { buildRows } from './intake'
import { Week, entries, end } from './week'

it('최근 일곱 밤의 정리와 회신을 원자료와 대조한다', () => {
  expect([...new Set(entries.map(e=>e.row.date))]).toEqual(data.places[0].nights.slice(0,7).map(n=>n.date).reverse())
  const html = renderToStaticMarkup(<Week initial={end}/>)
  expect(html).toContain('가상 상인회 대본 · 효과를 뜻하지 않아요')
  expect(html).toContain('그 주 서울시 자료 판정(해 본 일과 별개)')
  expect(html.replace('가상 상인회 대본 · 효과를 뜻하지 않아요','')).not.toMatch(/때문|덕분|효과|영향|매출 증가|«|»/)
  expect(entries).toHaveLength(script.days.flatMap(d=>d.messages).length)
  expect(html).toContain('쌓인 기록 '+entries.length+'건')
  for (const {name,row,original} of entries) {
    expect(name).toContain('가상')
    const night = data.places.find(p=>name.includes(p.name))!.nights.find(n=>n.date===row.date)!
    const [parsed] = buildRows([original])
    const block = html.split('data-entry="'+row.id+'"')[1].split('</article>')[0]
    for (const v of [parsed.date,parsed.place,parsed.kind,parsed.timeLabel,parsed.shops,parsed.evidence,parsed.role,parsed.received,parsed.status])
      expect(block).toContain(v ?? '빈칸')
    expect(row.ask).toBeNull()
    const reply = html.split('data-reply="'+row.id+'"')[1].split('</article>')[0]
    for (const m of [night.metrics.population,night.metrics.payment])
      expect(reply).toContain(m.status+(m.ratio==null?'':' '+m.ratio+'배'))
    expect(night.slots).toHaveLength(7)
  }
})

it('상인회별로 연락한 날과 되묻기, 가장 많이 쓴 창구를 센다', () => {
  const html = renderToStaticMarkup(<Week initial={end}/>)
  expect(script.groups).toHaveLength(3)
  script.groups.forEach((name,i)=>{
    const card = html.split(name)[1].split('</article>')[0]
    expect(card).toContain('보낸 날 6일 · 되묻기 1회')
    expect(card).toContain('자주 쓰는 창구 '+['카톡','문자','인스타 DM'][i]+' 4건')
    expect(card).toContain('해 본 일 6번')
  })
})
