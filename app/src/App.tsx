import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { defaults, rejudge } from './rejudge'
import data from './data/scorecard.json'

type Slot = { time: string; population: number | string | null; payment: number | string | null }

export function SlotTable({ slots, paymentMissing = '갱신 없음' }: { slots: Slot[]; paymentMissing?: string }) {
  return <table><caption>시각별 {displayLabels['관측값']}</caption><thead><tr>
    <th>시각</th><th>인구(명)</th><th>결제(건)</th>
  </tr></thead><tbody>{slots.map(s => <tr key={s.time}><th>{s.time}</th>
    <td>{s.population ?? '수집 없음'}</td><td>{typeof s.payment === 'number' ? s.payment : displayLabels[s.payment ?? paymentMissing] ?? s.payment ?? paymentMissing}</td></tr>)}</tbody></table>
}

type Place = typeof data.places[number]
type Night = Omit<Place['nights'][number], 'metrics' | 'label'> & ReturnType<typeof rejudge>
const places = data.places
const latest = places[0]?.nights[0]?.date
const url = (path: string, date: string) => '#' + path + '?night=' + date.replaceAll('-', '')
const missing = <span className="missing">값 없음</span>
const number = (value: number | null, suffix = '') => value === null ? missing : value.toLocaleString('ko-KR') + suffix
const ratio = (value: number | null) => value === null ? missing : String(value).replace(/^(\d+)$/, '$1.00').replace(/^(\d+\.\d)$/, '$10') + '배'
const dateName = (date: string) => new Intl.DateTimeFormat('ko-KR', {month:'long', day:'numeric', weekday:'long', timeZone:'UTC'}).format(new Date(date))
const nightName = (date: string) => dateName(date) + ' 밤'
const thresholdText = data.meta.thresholds[1] + '배 이상이면 늘었다고, ' + data.meta.thresholds[0].toFixed(2) + '배 이하면 줄었다고 봐요.'
function Panel({children}: {children: ReactNode}) {
  return <section className="panel stack">{children}</section>
}
const displayLabels: Record<string, string> = data.meta.labels
function verdict(n: Night, key: 'population' | 'payment') {
  const metric = n.metrics[key]
  const name = key === 'population' ? '사람' : '결제'
  if (metric.status.startsWith('판단 보류')) {
    return displayLabels['판단 보류'].replace('{지표}', name).replace('{횟수}', String(metric.count))
  }
  if (metric.status === '결제 자료 없음') return metric.status
  return name + ' ' + (displayLabels[metric.status] ?? metric.status)
}
function summary(n: Night) {
  if (n.label.startsWith('사람만 온 밤') || n.label === '사람과 결제가 함께 남은 밤') return n.label
  return verdict(n, 'population') + ' · ' + verdict(n, 'payment')
}
function nightRatio(n: Night, key: 'population' | 'payment') {
  // 밤 라벨이 «비교할 밤 부족»이어도 판정이 난 지표의 배수는 그대로 보여 준다(«참고»가 멀쩡한 지표에만 붙는 일을 막는다)
  return ratio(n.metrics[key].ratio)
}
function direction(status: string) {
  if (status === '오름') return <small className="up">▲ {displayLabels[status]}</small>
  if (status === '내림') return <small className="down">▼ {displayLabels[status]}</small>
  if (status === '비슷') return <small>비슷</small>
  return null
}
export function isHomeLate(latestNight: string, now: Date) {
  // 서울 새벽 3시부터 전날 밤 자료가 있어야 한다.
  const expected = new Date(now.getTime() + (9 - 3 - 24) * 3600_000).toISOString().slice(0, 10)
  return latestNight < expected
}

// 첫 화면에서 바로 보이게 하는 «다시 보는 밤» 한 장. 행사 밤 하나를 골라 두고, 숫자는 자료에서 읽는다(자료에 없으면 안 그린다).
export const featured = {code: 'POI009', date: '2026-12-12', lead: '광화문 겨울 행사 첫 토요일 밤'}
function Featured() {
  const p = places.find(p => p.code === featured.code)
  const n = p?.nights.find(n => n.date === featured.date)
  if (!p || !n || n.metrics.population.ratio === null) return null
  return <section className="panel stack featured"><h2>다시 보는 밤 · {dateName(featured.date)}</h2>
    <p>{featured.lead}, {p.name} 사람은 앞선 같은 요일 밤 {n.metrics.population.nights}번과 비교해 <b>{ratio(n.metrics.population.ratio)}</b>였어요.</p>
    <p className="note">행사 덕인지는 이 숫자만으로 알 수 없어요.</p>
    <a className="btn btn-main btn-block" href={url('/place/' + p.code, featured.date)}>이 밤 {p.name} 자세히 보기</a>
    <a className="btn btn-block" href={url('/', featured.date)}>그 밤 {places.length}곳 모두 보기</a></section>
}

function Home({date}: {date: string}) {
  const rows = places.flatMap(p => {
    const n = p.nights.find(n => n.date === date)
    return n ? [{p,n}] : []
  })
  function list(items: typeof rows) {
    return <><div className="row-head"><span>장소</span><span>사람 수</span><span>카드 결제</span></div><ul className="rows">
      {items.map(({p,n}) => <li key={p.code}><a className="row" href={url('/place/' + p.code,date)}>
        <span className="name">{p.name}<span className="sub">{summary(n)}</span></span>
        {(['population','payment'] as const).map(key =>
          <span className="v" key={key}>{nightRatio(n,key)}{direction(n.metrics[key].status)}</span>)}
      </a></li>)}</ul></>
  }
  const candidates = rows.filter(({n}) => n.label === '사람만 온 밤(다음 행사 후보)')
  const everCandidate = places.some(p => p.nights.some(n => n.label === '사람만 온 밤(다음 행사 후보)'))
  // 사람·결제 모두 판정(오름·비슷·내림)이 난 곳만 분모로 센다(판정 0곳인 밤이 «24곳 중 0»으로 읽히지 않게)
  const tally = (key: 'population' | 'payment') => {
    const judged = rows.filter(({n}) => ['오름','비슷','내림'].includes(n.metrics[key].status))
    return {up: judged.filter(({n}) => n.metrics[key].status === '오름').length, judged: judged.length}
  }
  const count = (label: string, t: {up: number; judged: number}) => t.judged
    ? <>{label} 늘어난 곳 <b>{t.up}</b>(비교할 수 있던 {t.judged}곳 중)</>
    : <>{label}{label === '결제' ? '는' : '은'} 비교할 밤 부족</>
  const people = tally('population'), pay = tally('payment')
  return <><section className="recap"><h1>골목 성적표</h1>
    <p><span>{date === latest ? '가장 최근 밤' : '다시 보는 밤'} · {dateName(date)} ·</span>{' '}
      <span>{rows.length}곳 · {count('사람', people)} ·</span>{' '}
      <span>{count('결제', pay)}</span></p>
    <p className="note">평소 같은 요일 밤과 비교</p>
  </section>
  {date === latest && isHomeLate(latest, new Date()) &&
    <p role="status" className="warn">전날 밤 자료가 아직 안 들어왔어요. 지금 보이는 건 {nightName(latest)}이에요. 마지막으로 자료를 받은 때는 {data.meta.last}이에요.</p>}
  <a className="btn btn-main btn-block guide-link" href={url('/guide',date)}>행사 끝난 뒤 갈 만한 옆 골목 보기</a>
  {date === latest && date !== featured.date && <Featured/>}
  <div className="grid grid-2"><div><Panel><p>밤 10시부터 새벽 1시까지, 30분마다 본 값이에요.</p><p className="note">마지막으로 자료를 받은 때 {data.meta.last}</p></Panel>
    <Panel><h2>사람은 늘었는데 결제는 늘지 않은 곳</h2><p>다음 행사 때 눈여겨볼 곳이에요.</p>
    {candidates.length ? list(candidates) : <p className="note">{everCandidate ? '이 밤에는 해당하는 곳이 없어요.' : `모은 ${data.meta.nights}밤 동안 기본 기준으로는 아직 없었어요. 장소 화면에서 비교 기준을 바꿔 볼 수 있어요.`}</p>}</Panel>
    <Panel><h2>숫자 읽는 법</h2><p>1.00배면 평소(앞선 같은 요일 밤)와 같아요. {thresholdText}</p>
      <p className="note">서울시 실시간 도시데이터는 지금 값만 보여 주고 지난 값은 남기지 않아요. 그래서 {dateName(data.meta.first.slice(0,10)).replace(/ \S+요일$/,'')}부터 30분마다 모아 평소와 비교해요.</p></Panel>
    <Panel><h2>이 성적표로 정하는 것</h2><ul className="decide">
      <li>다음 행사를 같은 자리·같은 시간에 또 열지, 바꿀지</li>
      <li>사람은 왔는데 결제가 늘지 않은 골목에 영업을 늘려 볼지</li>
      <li>행사가 끝난 뒤 어느 옆 골목으로 안내할지</li></ul>
      <p className="note">행사 덕인지는 이 화면만으로 가릴 수 없어요. 행사를 연 골목과 열지 않은 옆 골목을 같은 밤에 나란히 재 보는 시범에서 가려 볼 계획이에요(방법은 시범 첫 주에 정해요).</p></Panel></div>
    <Panel><h2>{rows.length}곳 전체 <span className="note">가나다순</span></h2><p>평소 같은 요일 밤의 몇 배인지</p>{list(rows)}</Panel></div></>
}

function Chart({n,metric}: {n: Night; metric:'population'|'payment'}) {
  const pairs = n.slots.map((s,i) => [s[metric],n.metrics[metric].baseline[i]])
  const max = Math.max(1,...pairs.flat().filter((v): v is number => typeof v === 'number'))
  const title = metric === 'population' ? '사람 수 (명)' : '30분마다 본 카드 결제 건수'
  return <div><h3>{title}</h3><svg className="chart" viewBox="0 0 280 100" preserveAspectRatio="none" role="img" aria-label={title}>
    <defs><pattern id={metric} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="var(--hatch)"/></pattern></defs>
    {pairs.map((pair,i) => pair.map((v,j) => {
      const known = typeof v === 'number'
      const height = known ? v/max*96 : 30
      return <rect key={i+'-'+j} x={i*40+5+j*15} y={99-height} width="13" height={height}
        fill={known ? j ? 'white' : 'var(--night)' : 'url(#'+metric+')'} stroke={known ? 'var(--night)' : 'var(--hatch)'}>
        <title>{n.slots[i].time} {j ? '평소' : '이 밤'} {typeof v === 'string' ? displayLabels[v] ?? v : v ?? '값 없음'}</title></rect>
    }))}</svg><div className="axis">{n.slots.map(s=><span key={s.time}>{s.time}</span>)}</div></div>
}
function recordKey(code:string,date:string) { return 'golmok:guide:'+code+':'+date }
function guided(code:string,date:string) {
  try { return window.localStorage.getItem(recordKey(code,date)) } catch { return null }
}
function Detail({p,selected}: {p:Place;selected:Night}) {
  const [settings, setSettings] = useState(defaults)
  const changes = [
    settings.up !== defaults.up && `늘었다고 보는 기준 ${settings.up}배`,
    settings.down !== defaults.down && `줄었다고 보는 기준 ${settings.down}배`,
    settings.limit !== defaults.limit && `같은 요일 밤 ${settings.limit}번`,
  ].filter((c): c is string => Boolean(c))
  const nights = changes.length ? p.nights.map(night => ({
    ...night, ...rejudge(night, p.nights, settings)
  })) : p.nights
  const n = nights.find(night => night.date === selected.date)!
  const resultChanged = changes.length > 0 && nights.some((night, i) =>
    night.label !== p.nights[i].label || JSON.stringify(night.metrics) !== JSON.stringify(p.nights[i].metrics))
  const banner = ruleBanner(changes, resultChanged)
  return <>{banner && <p className="warn rule-warning" role="status">{banner}</p>}
    <div className="grid grid-2b"><div><Panel><p className="kicker">{nightName(n.date)}</p><h1>{p.name}</h1><p className="big">{summary(n)}</p>
    <div className="pair">{(['population','payment'] as const).map(k=><div key={k}><p>{k==='population'?'사람 수':'카드 결제 건수'}</p><p className="huge">{nightRatio(n,k)}</p>
    <p className="note">{verdict(n,k)} · 비교에 쓴 값 {n.metrics[k].used}개(장소·시각별) · 앞선 같은 요일 밤 {n.metrics[k].nights}번</p></div>)}</div>
    </Panel>
    <Panel><h2>비교 기준 바꿔 보기</h2>
    <div className="thresholds">{(['up','down'] as const).map(key => <label key={key}>{key === 'up' ? '늘었다고 보는 기준' : '줄었다고 보는 기준'} <select
      value={settings[key]} onChange={e => setSettings({...settings, [key]:Number(e.target.value)})}>
      {(key === 'up' ? [1.1, defaults.up, 1.3, 1.5] : [0.7, defaults.down, 0.9, 0.95]).map(value =>
        <option key={value} value={value}>{value.toFixed(2)}배{value === defaults[key] ? ' (기본)' : ''}</option>)}</select></label>)}</div>
    <p>비교할 같은 요일 밤 수</p><div className="seg">{([1,2,3] as const).map(limit =>
      <button key={limit} aria-pressed={settings.limit === limit} onClick={() => setSettings({...settings, limit})}>{limit}번</button>)}</div>
    <button className="btn" disabled={!changes.length} onClick={() => setSettings(defaults)}>기본값으로</button></Panel>
    <Panel><h2>30분마다 본 값</h2><div className="legend"><span><i className="now"/>이 밤</span><span><i className="base"/>평소</span><span><i className="gap"/>값 없음</span></div>
    <Chart n={n} metric="population"/><Chart n={n} metric="payment"/><SlotTable slots={n.slots}/></Panel></div><div>
    <Panel><h2>서울시 예보와 실제</h2><p>평균 오차 · 서울시 {number(n.error[0],'%')} · 지난주 {number(n.error[1],'%')}</p>
    {[...new Set(n.forecast.map(f=>f.issue))].filter(t=>t && t!=='15:00').map(t=><p key={t}>{t} 예보 기준</p>)}
    <table><caption>정각에 본 사람 수 (명)</caption><thead><tr>{['시각','서울시 예보','지난주','실제'].map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{n.forecast.map(f=><tr key={f.time}><td>{f.time}</td><td>{number(f.city)}</td><td>{number(f.prior)}</td><td>{number(f.actual)}</td></tr>)}</tbody></table></Panel>
    <Panel><h2>한 줄 설명</h2><p>{nightName(n.date)}, {p.name}의 사람 수는 {nightRatio(n,'population')}, 카드 결제는 {nightRatio(n,'payment')}{n.metrics.payment.ratio === null ? '으로' : '로'} 표시돼요.</p><p className="note">정해진 틀로 만든 문장이에요.</p></Panel>
    <Panel><h2>이 골목의 밤들</h2>{nights.map(other=><a className="history" href={url('/place/'+p.code,other.date)} key={other.date} aria-current={other.date===n.date?'page':undefined}>
    <span>{nightName(other.date)} · {summary(other)} {guided(p.code,other.date) && '· 안내한 밤 '+guided(p.code,other.date)}
    <span className="night-values">사람 {nightRatio(other,'population')} · 결제 {nightRatio(other,'payment')}</span></span></a>)}</Panel></div></div></>
}

type Neighbor = {code:string; people:number|null; level:string|null; pay:number|null; late:boolean; typical:number|null; populationTime:string|null; paymentTime:string|null}
type Evening = Record<string,Record<string,{rows:Neighbor[];events:string[]}>>
type Culture = {title:string; place:string; time:string; start:string; end:string; meters:number}
const culture: {radius:number; source:string; venues:Record<string,Culture[]>} = data.guide.culture
const schedule: Record<string,Evening> = data.guide.schedule
const nameOf = (code:string) => places.find(p=>p.code===code)?.name
function Guide({date,late,recent}: {date:string;late:boolean;recent:boolean}) {
  const [venue,setVenue]=useState(data.guide.venues[0])
  const [time,setTime]=useState('22:00')
  const [custom,setCustom]=useState(false)
  const [message,setMessage]=useState('')
  const evening=schedule[date]
  const times=Object.keys(evening)
  function eveningMinutes(t:string) {
    const [h,m]=t.split(':').map(Number)
    return (h<12?h+24:h)*60+m
  }
  const nearest=times.reduce((a,b)=>Math.abs(eveningMinutes(b)-eveningMinutes(time))<Math.abs(eveningMinutes(a)-eveningMinutes(time))?b:a)
  const {rows,events}=evening[nearest][venue]
  function save(code:string) {
    try { window.localStorage.setItem(recordKey(code,date),time); setMessage(nameOf(code)+' 안내를 기록했어요.') }
    catch { setMessage('이 기기에는 기록을 남길 수 없어요.') }
  }
  const stale = recent && Date.now() - Date.parse(data.meta.last.replace(' ','T') + ':00+09:00') > 3*3600_000
  return <>{(stale || late) && <p role="status" className="warn">새 자료가 한동안 안 들어왔어요. 마지막으로 받은 때는 {data.meta.last}이에요. 아래는 그때까지 받은 값이에요.</p>}
    <div className="grid grid-2"><div><Panel><h1>방문객 안내</h1><p className="lead">행사 끝나고 어디로 가면 좋을까</p>
    <p className="kicker">행사장</p><div className="seg">{data.guide.venues.map(v=><button key={v} aria-pressed={v===venue} onClick={()=>{setVenue(v);setMessage('')}}>{nameOf(v)}</button>)}</div>
    <p className="kicker">행사 끝나는 시각</p><div className="seg">{times.slice(0,6).map(t=><button key={t} aria-pressed={!custom && t===time} onClick={()=>{setTime(t);setCustom(false);setMessage('')}}>{t}</button>)}<button aria-pressed={custom} onClick={()=>setCustom(true)}>직접 입력</button></div>
    {custom && <input aria-label="직접 입력할 종료 시각" type="time" value={time} onChange={e=>{setTime(e.target.value);setMessage('')}}/>}
    <label>어느 밤 자료로 볼까 <select value={recent?'recent':date} onChange={e=>{window.location.hash=e.target.value==='recent'?'#/guide':url('/guide',e.target.value)}}><option value="recent">가장 최근 밤으로 보기</option>{Object.keys(schedule).reverse().map(d=><option key={d} value={d}>{d===latest?'가장 최근 밤 · ':''}{nightName(d)}</option>)}</select></label>
    <p className="note">30분마다 모아 둔 실시간 도시데이터로 봐요.</p></Panel>
    <Panel><h2>이날 {nameOf(venue)} 행사</h2><p>{events.join(' · ') || missing}</p><p className="note">서울시 자료에는 행사 종료 시각이 없어 직접 골라요.</p></Panel>
    <Panel><h2>서울시 문화행사 정보 · {nameOf(venue)} {culture.radius}m 안, 그날 기간 중인 행사</h2>{venue in culture.venues ? (()=>{const list=culture.venues[venue].filter(e=>e.start<=date && date<=e.end)
      return list.length ? <ul className="culture">{list.map(e=><li key={e.title+e.start}><strong>{e.title}</strong><br/>{e.place} · 행사시간 «{e.time || '원문에 없음'}» · {e.start}~{e.end}</li>)}</ul> : <p>이날 {culture.radius}m 안에 기간 중인 행사가 없어요.</p>})()
      : <p>문화행사 정보에서 이 행사장 기준 좌표를 찾지 못해 붙이지 않았어요.</p>}
    <p className="note">낮 행사도 함께 나와요. 행사시간 글은 원문 그대로이고, 끝나는 시각은 글을 보고 직접 골라요. 목록은 받은 날 기준이라 지난 밤에 실제 열린 행사와 다를 수 있어요. {culture.source}</p></Panel></div>
    <div><h2>{nearest}에 갈 만한 옆 골목 {rows.length}곳</h2><p className="note">덜 붐비는 곳 먼저, 같으면 카드 결제 건수가 많은 곳 먼저예요.</p>
    {rows.some(r=>r.late) && <p className="warn">늦게 들어온 결제 값이 있어요. 줄마다 적힌 시각을 확인해 주세요.</p>}
    {rows.map(r=><Panel key={r.code}><a className="history" href={url('/place/'+r.code,date)}>{nameOf(r.code)}</a>
    <div className="pair"><div><p className="kicker">붐비는 정도</p><strong>{r.level || missing}</strong><p>{number(r.people,'명')}</p></div>
    <div><p className="kicker">30분마다 본 카드 결제 건수</p><strong>{number(r.pay,'건')}</strong><p>{r.typical === null ? '평소 값 없음(비교할 밤 부족)' : '평소 같은 때 '+number(r.typical,'건')}</p></div></div><p className="note">서울시 자료 시각 · 사람 {r.populationTime ?? missing} · 결제 {r.paymentTime ?? missing}</p>
    <button className="btn btn-main" onClick={()=>save(r.code)}>{guided(r.code,date) === time ? "안내함" : "여기로 안내"}</button></Panel>)}<p role="status">{message}</p></div></div></>
}
function About() {
  return <div className="grid grid-2"><div><Panel><h1>자료와 한계</h1><h2>어디서 온 숫자인가</h2><p>{data.meta.source}예요. 장소마다 사람 수와 카드 결제 건수를 30분마다 모았어요.</p><p>방문객 안내의 행사 목록은 아래 자료에서 가져왔어요. {culture.source}</p></Panel>
    <Panel><h2>언제, 얼마나 모았나</h2><p className="big">{places[0].nights.length}밤 · {places.length}곳</p><p>{data.meta.first} ~ {data.meta.last}(서울 시각)</p>
    <p>밤 10시~새벽 1시에 30분마다 받는 사람 수 가운데 못 받은 것 {data.meta.missing}번 ({data.meta.missingPercent}%)</p></Panel></div><div><Panel><h2>이 숫자로 말할 수 없는 것 세 가지</h2><ol>
    <li>카드 결제는 매출액이 아니에요. 한 카드사의 건수예요.</li><li>30분마다 본 카드 결제 건수로 밤 전체 거래량을 알 수는 없어요.</li>
    <li>비교할 같은 요일 밤이 아직 적어요. {thresholdText}</li></ol><p>사람 수는 서울시 추정 범위의 가운데 값이에요.</p></Panel>
    <Panel><h2>미리 한 것과 현장에서 한 것</h2><p>미리 모은 자료로 성적표를 만들었어요. 현장 안내 기록은 이 기기에 저장해요.</p><a className="btn" href={typeof window === "undefined" ? "index.html" : window.location.href.split("#")[0]} download="골목-성적표.html">저장본 내려받기</a></Panel></div></div>
}
export function Screen({hash}: {hash:string}) {
  const [path,query]=(hash.slice(1)||'/').split('?')
  const params=new URLSearchParams(query)
  const p=places.find(p=>path==='/place/'+p.code)
  const raw=params.get('night')
  const date=raw===null?latest:raw.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')
  const n=p?.nights.find(n=>n.date===date)
  const state=params.get('state')
  let body
  if(state==='loading') body=<Panel><p aria-busy="true">자료를 여는 중이에요.</p><div className="skel tall"/></Panel>
  else if(state==='error') body=<Panel><p role="alert">자료를 읽지 못했어요.</p><a className="btn" href={'#'+path}>다시 열기</a></Panel>
  else if(state==='empty' || (!Object.hasOwn(schedule,date) && path!=='/about')) body=<Panel><h2>이 밤의 자료가 없어요</h2>{missing}<a className="btn" href="#/">가장 최근 밤 보기</a></Panel>
  else if(path==='/') body=<Home date={date}/>
  else if(path==='/guide') body=<Guide key={date} date={date} recent={raw===null} late={state==='late'}/>
  else if(path==='/about') body=<About/>
  else if(p && n) body=<Detail key={p.code} p={p} selected={n}/>
  else body=<Panel><h1>이 주소의 화면을 찾지 못했어요</h1></Panel>
  return <><header className="top"><div className="top-in"><a className="brand" href={path==='/'?'#/':url('/',date)}>{path==='/'?'골목 성적표':'‹ 목록'}</a>
    <span className="sub">{p?.name ?? (path==='/guide'?'행사 끝난 뒤 옆 골목 안내':path==='/about'?'자료와 한계':Object.hasOwn(schedule,date) ? Number(date.slice(5,7))+'/'+Number(date.slice(8))+'('+new Intl.DateTimeFormat('ko-KR',{weekday:'short',timeZone:'UTC'}).format(new Date(date))+') 밤, 골목에 사람과 결제가 남았나' : '골목 성적표' )}</span></div></header>
    <main className="wrap">{body}<footer className="source"><p>{data.meta.citation}</p><a href="#/about">자료를 어떻게 모았고 무엇을 모르는지 보기</a></footer></main></>
}
function subscribe(update:()=>void) {
  window.addEventListener('hashchange',update)
  return ()=>window.removeEventListener('hashchange',update)
}
export function App() {
  return <Screen hash={useSyncExternalStore(subscribe,()=>window.location.hash)}/>
}

/** 손잡이를 하나라도 바꾸면 늘 «공식 판정 아님» 띠(종합_1215 4번). 결과가 기본과 같으면 그 사실만 덧붙인다. */
export function ruleBanner(changes: string[], resultChanged: boolean): string | null {
  if (!changes.length) return null
  return `기본 기준이 아니에요 — 바꾼 값: ${changes.join(' · ')}` + (resultChanged ? '' : ' (이 장소는 결과가 기본과 같아요)')
}
