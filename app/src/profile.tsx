import { useEffect, useState } from 'react'
import data from './data/scorecard.json'
import { requestHub, type RecordRow, type RecordsData } from './intake'
import { popState } from './docent'
import { calendarDay, SLOTS, WEEKDAYS, type Allday } from './tonight'

const days: Allday = data.allday
const schedule: Record<string,Record<string,Record<string,{events:string[]}>>> = data.guide.schedule
const fmt = (value:number) => value.toLocaleString('ko-KR')

function median(values:unknown[]) {
  const a = values.filter((x): x is number => typeof x === 'number').sort((x,y)=>x-y)
  const mid = Math.floor(a.length/2)
  return a.length%2 ? a[mid] : (a[mid-1]+a[mid])/2
}

const profiles = data.places.map(place => {
  const matrix = WEEKDAYS.map((_,day)=>SLOTS.map(time=>
    days[place.code]?.[calendarDay(day,time)]?.[time]?.[0]))
  const week = matrix.map(median)
  const hours = SLOTS.map((_,i)=>median(matrix.map(row=>row[i])))
  return {place, week, hours, norm:Math.hypot(...week)}
})

/** 요일별 사람 수 비율의 코사인 유사도가 가장 높은 두 곳 */
export function similarPlaces(code:string) {
  const me = profiles.find(r=>r.place.code===code)
  if (!me?.norm) return []
  return profiles.filter(r=>r.place.code!==code && r.norm)
    .map(r=>({place:r.place, score:me.week.reduce((sum,x,i)=>sum+x*r.week[i],0)/(me.norm*r.norm)}))
    .sort((a,b)=>b.score-a.score).slice(0,2).map(r=>r.place)
}

const md = (date:string) => Number(date.slice(5,7))+'/'+Number(date.slice(8,10))
const VERDICT = {up:'늘었음', same:'비슷', down:'줄었음', hold:'보류'} as const
export const SIMILAR_EMPTY = '아직 비슷한 골목 기록이 없어요'

/** 운영실 기록(/api/records) 가운데 비슷한 골목 것만 최대 3줄. 그 밤 판정은 scorecard.json 값. */
export function similarLines(rows: RecordRow[], names: string[]) {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of rows) {
    if (!r.place || !names.includes(r.place) || !r.date || !r.kind || r.ask) continue
    const key = r.place+'|'+r.date+'|'+r.kind
    if (seen.has(key)) continue
    seen.add(key)
    const night = data.places.find(p=>p.name===r.place)?.nights.find(n=>n.date===r.date)
    const result = night ? '그 밤 사람 '+VERDICT[popState(night.metrics.population.status)] : '그 밤 성적표가 아직 없어요'
    out.push(`비슷한 골목 ${r.place}: ${md(r.date)} 밤 ${r.kind} → ${result}`)
    if (out.length === 3) break
  }
  return out
}

export type SimilarState = {kind:'loading'} | {kind:'fail'} | {kind:'ok', lines:string[], demo:boolean}

export function SimilarRecordsView({state}:{state:SimilarState}) {
  return <div className="stack" aria-live="polite">
    <h3>비슷한 골목에서 해 본 일 <span className="chip chip-now">구현</span></h3>
    {state.kind==='loading' ? <p className="note">기록을 불러오는 중이에요.</p>
      : state.kind==='fail' ? <p className="warn">갱신 실패 · 운영실 기록을 불러오지 못했어요.</p>
      : !state.lines.length ? <p>{SIMILAR_EMPTY}</p>
      : state.lines.map(l=><p key={l}>{l}{state.demo && <> <span className="chip chip-wait">시연 입력</span></>}</p>)}
    <p className="note">운영실에 들어온 기록 최근 20건에서 위 두 곳 것만 골라요. 사람은 서울시 추정 인구 판정이고, 원인을 뜻하지 않아요.</p>
  </div>
}

function SimilarRecords({names}:{names:string[]}) {
  const [state, setState] = useState<SimilarState>({kind:'loading'})
  const key = names.join('|')
  useEffect(()=>{
    let live = true
    setState({kind:'loading'})
    requestHub().then((d: RecordsData & {source?:string})=>{
      if (live) setState({kind:'ok', lines:similarLines(d.recent ?? [], key.split('|')), demo:String(d.source ?? '').includes('시연 입력')})
    }).catch(()=>{ if (live) setState({kind:'fail'}) })
    return ()=>{ live = false }
  }, [key])
  return <SimilarRecordsView state={state}/>
}

export function Profile({code}:{code:string}) {
  const {place, week, hours, norm} = profiles.find(r=>r.place.code===code)!
  if (!norm || !hours.every(Number.isFinite) || !hours[0])
    return <section className="panel"><h2>이 골목 밤 프로필</h2>평소 모습을 비교할 자료가 부족해요.</section>
  const max = Math.max(...week)
  const peak = Math.max(...hours)
  const dayNames = (value:number)=>WEEKDAYS.filter((_,i)=>week[i]===value).join('·')
  const ratio = Math.round(hours[6]*100/hours[0])
  const flat = max === Math.min(...week)
  const last = place.name.replace(/\)$/,'').slice(-1)
  const topic = (last.charCodeAt(0)-0xac00)%28 ? '은':'는'
  const counts = {up:0,same:0,down:0,hold:0}
  const increased = place.nights.filter(n=>{
    const state = popState(n.metrics.population.status)
    counts[state]++
    return state==='up'
  })
  const similar = similarPlaces(code)

  return <section className="panel stack" aria-label="이 골목 밤 프로필">
    <h2>이 골목 밤 프로필</h2>
    <p className="big">{place.name}{topic} 평소 {flat ? '요일마다 밤 인구가 같고' : dayNames(max)+'요일 밤이 가장 붐비고'}, 새벽 1시의 추정 인구는 밤 10시의 {ratio}%예요.</p>
    <div className="grid grid-2">
      <div className="stack">
        <h3>{flat ? '요일별 평소 사람 수' : dayNames(Math.min(...week))+'요일 밤이 가장 한산해요'}</h3>
        {week.map((x,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'2em 1fr 6em',alignItems:'center',fontVariantNumeric:'tabular-nums'}}>
          <b>{WEEKDAYS[i]}</b>
          <span style={{background:'var(--night-soft)',borderRadius:4}}>
            <span style={{display:'block',height:12,width:x/max*100+'%',background:x===max?'var(--night)':'#7085a6',borderRadius:4}}/>
          </span>
          <span style={{textAlign:'right'}}>{fmt(x)}명</span>
        </div>)}
        <p className="note">서울시 추정 인구예요. 밤 10시부터 새벽 1시까지 30분마다 본 평소 사람 수의 가운데 값이에요.</p>
      </div>
      <div className="stack">
        <h3>평소 가장 붐비는 시각(일곱 요일 가운데 값)</h3>
        <strong>{SLOTS.filter((_,i)=>hours[i]===peak).join(' · ')} · {fmt(peak)}명</strong>
        <p>새벽 1시 ÷ 밤 10시<br/>{fmt(hours[6])}명 ÷ {fmt(hours[0])}명 × 100 ≈ {ratio}%</p>
        <p className="note">시각마다 일곱 요일의 가운데 값을 비교했어요. 같은 사람이 계속 머물렀는지는 알 수 없어요.</p>
        <h3>지금까지 사람 수 판정 기록</h3>
        <p>늘었음 {counts.up}밤 · 비슷 {counts.same}밤 · 줄었음 {counts.down}밤 · 보류 {counts.hold}밤</p>
        {increased.map(n=>{
          const events = [...new Set(Object.values(schedule[n.date]??{}).flatMap(t=>t[code]?.events??[]))]
          return <div key={n.date}><b>늘었음 · {n.date}</b> · {!n.weather?.seen?'날씨 미확인':n.weather.wet?'비 옴':'비 안 옴'}
            {!!events.length && <details><summary>그 밤 근처 행사: {events[0]}{events.length>1 && ' 외 '+(events.length-1)+'건'}</summary>
              {events.slice(1).map(e=><p key={e}>{e}</p>)}</details>}
          </div>
        })}
        <h3>이 골목과 밤 모양이 비슷한 곳</h3>
        <div style={{display:'flex',flexWrap:'wrap',gap:8}}>{similar.map(p=>
          <a key={p.code} className="btn" href={'#/place/'+p.code}>{p.name}</a>)}</div>
        <p className="note">요일별 사람 수 비율을 비교해 코사인 유사도가 가장 높은 두 곳을 골랐어요.</p>
      </div>
    </div>
    <SimilarRecords names={similar.map(p=>p.name)}/>
  </section>
}
