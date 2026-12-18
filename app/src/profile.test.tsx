import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import data from './data/scorecard.json'
import { Profile, similarLines, SimilarRecordsView, similarPlaces, SIMILAR_EMPTY } from './profile'
import type { RecordRow } from './intake'

const rec = (over: Partial<RecordRow>): RecordRow => ({
  date: null, place: null, kind: null, timeLabel: null, shops: null, evidence: '없음',
  role: '사장님', received: '2026-12-18 10:00', status: '상인회 말', ask: null, ...over,
})

const times = ['22:00','22:30','23:00','23:30','00:00','00:30','01:00']
const days = [...'일월화수목금토']
const raw: Record<string,Record<string,Record<string,unknown[]>>> = data.allday
const fourth = (a:number[]) => [...a].sort((x,y)=>x-y)[3]
const rows = data.places.map(p => {
  const matrix = days.map((_,i)=>times.map((t,j)=>{
    const value = raw[p.code][j<4 ? i : (i+1)%7][t][0]
    if(typeof value !== 'number') throw Error(p.code+t)
    return value
  }))
  const week = matrix.map(fourth)
  return {p, week, unit:week.map(x=>x/Math.hypot(...week)), hours:times.map((_,j)=>fourth(matrix.map(a=>a[j])))}
})

it('24곳 모두 표시한다',()=>expect(rows).toHaveLength(24))
for(const row of rows) it(row.p.name+' 원자료와 대조',()=>{
  const {p,week,hours,unit} = row
  const html = renderToStaticMarkup(<Profile code={p.code}/>)
  const text = html.replace(/<[^>]+>/g,'')
  const fmt = (x:number)=>x.toLocaleString('ko-KR')
  week.forEach((x,i)=>expect(text).toContain(days[i]+fmt(x)+'명'))
  const tied = (a:number[],labels:string[],value:number)=>a.flatMap((x,i)=>x===value?[labels[i]]:[])
  if(new Set(week).size===1) expect(text).toContain('요일마다 밤 인구가 같고')
  else {
    expect(text).toContain(tied(week,days,Math.max(...week)).join('·')+'요일 밤이 가장 붐비고')
    expect(text).toContain(tied(week,days,Math.min(...week)).join('·')+'요일 밤이 가장 한산')
  }
  expect(text).toContain(tied(hours,times,Math.max(...hours)).join(' · ')+' · '+fmt(Math.max(...hours))+'명')
  const percent = Math.round(100*hours[6]/hours[0])
  expect(text).toContain('새벽 1시의 추정 인구는 밤 10시의 '+percent+'%예요')
  expect(text).toContain('평소 가장 붐비는 시각(일곱 요일 가운데 값)')
  expect(text).toContain(fmt(hours[6])+'명 ÷ '+fmt(hours[0])+'명 × 100 ≈ '+percent+'%')
  const states = p.nights.map(n=>n.metrics.population.status)
  const counts = ['오름','비슷','내림'].map(s=>states.filter(x=>x===s).length)
  counts.push(states.length-counts.reduce((a,b)=>a+b))
  ;['늘었음','비슷','줄었음','보류'].forEach((s,i)=>expect(text).toContain(s+' '+counts[i]+'밤'))
  for(const n of p.nights.filter(n=>n.metrics.population.status==='오름')){
    expect(text).toContain(n.date)
    expect(text).toContain(n.weather?.wet?'비 옴':'비 안 옴')
    const schedule: Record<string,Record<string,Record<string,{events:string[]}>>> = data.guide.schedule
    for(const e of schedule[n.date]['21:00'][p.code]?.events??[]) expect(html).toContain(e.replaceAll('&','&amp;').replaceAll("'",'&#x27;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;'))
  }
  const distance = (r:typeof row)=>Math.hypot(...unit.map((x,i)=>x-r.unit[i]))
  const nearest = rows.filter(r=>r!==row).sort((a,b)=>distance(a)-distance(b)).slice(0,2)
  expect([...html.matchAll(/href="#\/place\/([^"]+)"/g)].map(m=>m[1])).toEqual(nearest.map(r=>r.p.code))
  expect(text).not.toMatch(/때문|덕분|영향으로|효과로|«|»/)
})

describe('비슷한 골목에서 해 본 일', () => {
  const base = data.places.find(p => p.nights.length > 0)!
  const names = similarPlaces(base.code).map(p => p.name)
  const other = data.places.find(p => p.name === names[0])!
  const night = other.nights[0]
  const word = ({오름:'늘었음',비슷:'비슷',내림:'줄었음'} as Record<string,string>)[night.metrics.population.status] ?? '보류'
  const md = (d:string)=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10))

  it('비슷한 곳은 화면 링크 두 곳과 같다', () => {
    const html = renderToStaticMarkup(<Profile code={base.code}/>)
    const linked = [...html.matchAll(/href="#\/place\/([^"]+)"/g)].map(m=>m[1])
    expect(similarPlaces(base.code).map(p=>p.code)).toEqual(linked)
  })
  it('비슷한 골목 기록만, 그 밤 판정은 scorecard 값, 최대 3줄', () => {
    const rows = [
      rec({ place: other.name, date: night.date, kind: '영업 연장', timeLabel: '23:00' }),
      rec({ place: base.name, date: night.date, kind: '행사' }),            // 자기 골목은 뺀다
      rec({ place: other.name, date: night.date, kind: '할인', ask: '몇 시까지 여셨어요?' }), // 되묻는 중은 뺀다
      rec({ place: other.name, date: night.date, kind: null }),
      rec({ place: other.name, date: night.date, kind: '영업 연장', timeLabel: '23:00' }), // 같은 줄은 한 번
      rec({ place: other.name, date: '2026-01-01', kind: '행사' }),
    ]
    const lines = similarLines(rows, names)
    expect(lines[0]).toBe(`비슷한 골목 ${other.name}: ${md(night.date)} 밤 영업 연장 → 그 밤 사람 ${word}`)
    expect(lines.join()).not.toContain(base.name + ':')
    expect(lines[1]).toBe(`비슷한 골목 ${other.name}: 1/1 밤 행사 → 그 밤 성적표가 아직 없어요`)
    expect(lines).toHaveLength(2)
    const many = ['행사','할인','공연','거리 정비'].map(kind=>rec({ place: other.name, date: night.date, kind }))
    expect(similarLines(many, names)).toHaveLength(3)
  })
  it('기록 없음·실패·시연 입력 꼬리표', () => {
    const text = (s: Parameters<typeof SimilarRecordsView>[0]['state']) => renderToStaticMarkup(<SimilarRecordsView state={s}/>).replace(/<[^>]+>/g,'')
    expect(text({ kind: 'ok', lines: [], demo: false })).toContain(SIMILAR_EMPTY)
    expect(text({ kind: 'fail' })).toContain('갱신 실패')
    const ok = text({ kind: 'ok', lines: ['비슷한 골목 가: 1/1 밤 행사 → 그 밤 사람 늘었음'], demo: true })
    expect(ok).toContain('시연 입력')
    expect(ok).toContain('원인을 뜻하지 않아요')
    expect(text({ kind: 'ok', lines: ['x'], demo: false })).not.toContain('시연 입력')
    expect(ok).not.toMatch(/«|»/)
  })
  it('화면 칸 꼬리표: 붙이는 건 구현, (계획) 문장은 사라짐', () => {
    const html = renderToStaticMarkup(<Profile code={base.code}/>)
    expect(html).toContain('비슷한 골목에서 해 본 일')
    expect(html).toContain('구현')
    expect(html).not.toContain('붙어요(계획)')
  })
})
