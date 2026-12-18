import { useEffect, useState } from 'react'
import script from './data/week_script.json'
import data from './data/scorecard.json'
import { buildRows, type HubMessage, type HubRow } from './intake'

// 새 자료가 들어와도 주말 행사는 같은 요일에 둔다.
const weekday = (date:string) => new Date(date).getUTCDay()
const days = data.places[0].nights.slice(0,7).reverse().map(({date}) => {
  const {messages} = script.days.find(d=>weekday(d.date)===weekday(date))!
  const contacts = messages.map(m => {
    const original: HubMessage = {
      id: date+'-'+m.group, channel: m.channel as HubMessage['channel'],
      received: date+' '+m.at, role: '사무국', text: m.text,
    }
    const [first] = buildRows([original])
    const [row] = m.answer ? buildRows([{...original,text:m.text+' '+m.answer}]) : [first]
    const slots = data.places.find(p=>p.code===row.placeCode)?.nights.find(n=>n.date===date)?.slots
    return {original,first,row,slots,name:script.groups[m.group],answer:m.answer}
  })
  return {date,contacts}
})
export const entries = days.flatMap(d=>d.contacts)
type Entry = typeof entries[number]
const frames = days.flatMap(({contacts},day)=>[
  ...contacts.map((_,i)=>({day,count:i+1,phase:0})),
  ...[1,2].map(phase=>({day,count:contacts.length,phase})),
])
export const end = frames.length
const labels = ['연락과 정리','서울시 자료 수집','성적표 회신']
const short = (date:string)=>date.slice(5).replace('-','/')

function Fields({row}: {row:HubRow}) {
  const values = {'날짜':row.date,'골목':row.place,'해 본 일':row.kind,'시각':row.timeLabel,
    '참여 가게':row.shops,'증빙':row.evidence,'보낸 사람':row.role,'받은 시각':row.received}
  return <><strong>중개 서버 정리 · {row.status}</strong>
    <dl className="week-fields">{Object.entries(values).map(([k,v])=>
      <div key={k}><dt>{k}</dt><dd>{v ?? '빈칸'}</dd></div>)}</dl></>
}

function Day({contacts,phase}: {contacts:Entry[],phase:number}) {
  return <>
    {contacts.map(({first,name,answer,row})=><article key={row.id} data-entry={row.id}>
      <b>{row.received.slice(11)} · {row.channel} · {name}</b>
      <p>“{first.text}”</p><Fields row={first}/>
      {first.ask && <><p>되묻기　{first.ask} “{answer}”</p><Fields row={row}/></>}
    </article>)}
    {phase>=1 && <section className="week-night">
      <b>22:00 ~ 새벽 01:00</b><h3>서울시 자료 30분마다 7번 모음</h3>
      <p>위는 사람(명), 아래는 결제(건)예요.</p>
      {contacts.map(({row,slots})=><div key={row.id}>
        <strong>{row.place}</strong>
        <div className="week-slots">{slots?.map(s=><div key={s.time}>
          <small>{s.time}</small><div>{s.population ?? '빈칸'}</div><div>{s.payment ?? '빈칸'}</div>
        </div>)}</div></div>)}
    </section>}
    {phase>=2 && <><h3>다음 날 08:00 · 성적표 회신</h3>
      {contacts.map(({row,name})=><article key={row.id} data-reply={row.id}>
        <b>{name}</b>
        <div>사람 {row.peopleStatus} {row.peopleRatio!=null && row.peopleRatio+'배'}　결제 {row.payStatus} {row.payRatio!=null && row.payRatio+'배'}</div>
      </article>)}</>}
  </>
}

function Records({sent,done}: {sent:Entry[],done:boolean}) {
  return <aside className="week-records">
    <h2>쌓인 기록 {sent.length}건</h2>
    {done && <><p>가상 상인회 대본 · 효과를 뜻하지 않아요</p><h3>이번 주 묶음</h3></>}
    {script.groups.map(name=>{
      const group = sent.filter(e=>e.name===name)
      const channels = group.map(e=>e.row.channel)
      const count = (c:string)=>channels.filter(v=>v===c).length
      const top = [...new Set(channels)].sort((a,b)=>count(b)-count(a))[0]
      return <article key={name}><b>{name}</b>
        <div>보낸 날 {new Set(group.map(e=>e.row.date)).size}일 · 되묻기 {group.filter(e=>e.first.ask).length}회</div>
        <div>자주 쓰는 창구 {top ? top+' '+count(top)+'건':'아직 없음'}</div>
        {done && <div className="stack">
          <div className="panel"><strong>해 본 일 {group.length}번</strong></div>
          <div className="panel"><strong>그 주 서울시 자료 판정(해 본 일과 별개)</strong>
          {(['peopleStatus','payStatus'] as const).map(key=><div key={key}>
            {key==='peopleStatus'?'사람':'결제'} {['오름','비슷','내림', '기타'].map((status,i)=>
              {
              const nights = group.filter(e=>i===3 ? !['오름','비슷','내림'].includes(e.row[key]) : e.row[key]===status).length
              return i===3 && !nights ? '' : ['늘었음','비슷','줄었음','판정 없음'][i]+' '+nights+'밤'
            }).filter(Boolean).join(' · ')}
          </div>)}</div></div>}
      </article>
    })}
  </aside>
}

export function Week({initial=0}:{initial?:number}) {
  const [step,setStep] = useState(initial)
  const [playing,setPlaying] = useState(false)
  const done = step===end
  const {day,count,phase} = frames[Math.min(step,end-1)]
  function jump(next:number) {
    setPlaying(false)
    setStep(next)
  }
  useEffect(()=>{
    if (!playing || done) return
    const timer = window.setTimeout(()=>setStep(step+1),1800)
    return ()=>window.clearTimeout(timer)
  },[playing,done,step])
  const today = days[day].contacts.slice(0,count)
  const past = days.slice(0,day)
  return <div className="week">
    <h1>일주일 돌려 보기</h1>
    <p>{script.note} 사람은 서울시 추정 인구(명), 결제는 한 카드사의 결제 건수(매출 아님)예요.</p>
    <div className="week-days">{days.map(({date},i)=><button key={date} aria-pressed={day===i}
      onClick={()=>jump(frames.findIndex(f=>f.day===i))}>{short(date)}<br/>{'일월화수목금토'[new Date(date).getUTCDay()]}</button>)}</div>
    <div className="week-controls">
      <button onClick={()=>{if(done) setStep(0); setPlaying(done || !playing)}}>{playing&&!done?'일시정지':'재생'}</button>
      <button disabled={done} onClick={()=>jump(step+1)}>한 칸씩</button>
      <button onClick={()=>jump(0)}>처음으로</button>
      <b aria-live="polite">{done?'이번 주 묶음':short(days[day].date)+' · '+labels[phase]}</b>
    </div>
    <div className="week-grid">
      <Records sent={[...past.flatMap(d=>d.contacts),...today]} done={done}/>
      <div className="week-feed" key={day}>
        <h2>{short(days[day].date)} 밤</h2>
        <div className="week-scroll" ref={el=>{if(el) el.scrollTop=el.scrollHeight}}>
          <Day contacts={today} phase={phase}/>
        </div>
        {past.slice().reverse().map(d=><details key={d.date}>
          <summary>{short(d.date)} 밤 기록 · 연락 {d.contacts.length}건</summary>
          <Day contacts={d.contacts} phase={2}/>
        </details>)}
      </div>
    </div>
    <p>이 화면은 가상 상인회 셋의 일주일을 우리가 대본으로 만든 시연이에요. 정리 규칙과 성적표 판정은 실제로 돌아가는 코드와 서울시 자료예요.</p>
  </div>
}
