import { Profile } from './profile'
import { Sangga, SangkwonSales } from './sangga'
import { DataPage } from './datapage'
import { Scoring } from './scoring'
import { liveScore } from './livescore'
import logo from '../../docs/brand/logo.svg?raw'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { defaults, rejudge } from './rejudge'
import { SLOTS, WEEKDAYS, tonight, tonightNow, type Allday, type Order } from './tonight'
import data from './data/scorecard.json'
import { POLICIES, policiesFor, type PolicyHit } from './policies'
import { clock, forecastAtOne, isStale, middle, showLive, useLive, weatherNow, type LivePlace, type LiveState } from './live'
import geo from './data/places_geo.json'
import { CANDIDATE, bothUp, docent, popState, type PopState } from './docent'
import { verdictText } from './verdict'
import { Use } from './Use'
import { Report } from './report'
import { url } from './delivery'
import { Week } from './week'
import { Hub, KAKAO_CHAT } from './hub'
import { PILOT, PILOT_EMPTY, READY, STRUCTURE_LEAD, STRUCTURE_SOURCE, STRUCTURE_TITLE, structureRows } from './structure'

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
const missing = <span className="missing">값 없음</span>
const number = (value: number | null, suffix = '') => value === null ? missing : value.toLocaleString('ko-KR') + suffix
const times = (value: number) => String(value).replace(/^(\d+)$/, '$1.00').replace(/^(\d+\.\d)$/, '$10') + '배'
/** 배수를 «평소보다 몇 % 많은/적은»으로(팀 12/17 수치 표현 1안). 화면 배수 자리(둘째 자리 넘게 늘린 값 포함)를 그대로 따라가 판정과 어긋나지 않는다. */
export function percent(value: number) {
  const places = Math.max(0, Math.min(4, (String(value).split('.')[1] ?? '').length - 2))
  return Number((Math.abs(value - 1) * 100).toFixed(places))
}
export function pctText(value: number, past = false) {
  const d = percent(value)
  if (d === 0) return past ? '평소와 같았어요' : '평소와 같아요'
  return d + '% ' + (value > 1 ? (past ? '많았어요' : '많아요') : (past ? '적었어요' : '적어요'))
}
/** 목록 줄처럼 좁은 칸: «+56%»·«−17%». 머리 글이 «평소보다 몇 % 많은지 적은지»를 먼저 말한다. */
export const pctShort = (value: number) => (percent(value) === 0 ? '' : value > 1 ? '+' : '−') + percent(value) + '%'
const ratio = (value: number | null, short = false) => value === null ? missing : <>{short ? pctShort(value) : pctText(value)}<span className="times"> {times(value)}</span></>
/** 장소 화면 큰 숫자: «56%»는 크게, «많아요»는 작게 한 줄에(두 줄로 밀려 아래 칸이 내려가지 않게) */
const bigRatio = (value: number | null) => {
  if (value === null) return missing
  const text = pctText(value), cut = text.indexOf('% ') + 1
  return cut ? <><span>{text.slice(0, cut)}<span className="word">{text.slice(cut)}</span></span><span className="times"> {times(value)}</span></> : ratio(value)
}
const dateName = (date: string) => new Intl.DateTimeFormat('ko-KR', {month:'long', day:'numeric', weekday:'long', timeZone:'UTC'}).format(new Date(date))
const nightName = (date: string) => dateName(date) + ' 밤'
const upText = (value: number) => percent(value) + '% 이상 많으면'
const downText = (value: number) => (Number.isInteger(percent(value)) ? '' : '약 ') + Math.round(percent(value)) + '% 이상 적으면'
const thresholdText = '평소보다 ' + upText(data.meta.thresholds[1]) + ' 늘었다고, ' + downText(data.meta.thresholds[0]) + ' 줄었다고 봐요.'
function Panel({children}: {children: ReactNode}) {
  return <section className="panel stack">{children}</section>
}
const displayLabels: Record<string, string> = data.meta.labels
function verdict(n: Night, key: 'population' | 'payment') {
  return verdictText(n.metrics[key], key === 'population' ? '사람' : '결제', displayLabels)
}
function summary(n: Night) {
  if (n.label.startsWith('사람만 온 밤') || n.label === '사람과 결제가 함께 늘어난 밤') return n.label
  return verdict(n, 'population') + ' · ' + verdict(n, 'payment')
}
function nightRatio(n: Night, key: 'population' | 'payment', short = false) {
  // 밤 라벨이 «비교할 밤 부족»이어도 판정이 난 지표의 배수는 그대로 보여 준다(«참고»가 멀쩡한 지표에만 붙는 일을 막는다)
  return ratio(n.metrics[key].ratio, short)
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

/** 12/16(수)처럼 짧은 날짜(첫 화면 한 줄 문장용, 예전 첫 화면 머리띠 부제와 같은 꼴) */
export const shortDay = (date: string) => `${Number(date.slice(5,7))}/${Number(date.slice(8))}(${new Intl.DateTimeFormat('ko-KR',{weekday:'short',timeZone:'UTC'}).format(new Date(date))})`
/**
 * 첫 화면 한 줄 문장(12/17 디자인팀: 조용한 밤에 “늘어난 곳 1”이 굵게 보이면 “효과 없음”처럼 읽힘).
 * 새 기준은 만들지 않는다. 장소마다 이미 난 판정(오름·비슷·내림)을 세어, 판정 난 곳의 절반 넘게가 같은 판정이면 “대체로 …”라고 쓴다.
 * 사람·결제 어느 쪽도 절반을 넘는 판정이 없으면 null(문장 없이 숫자만 보인다).
 */
export function nightSentence(date: string, statuses: {population: string; payment: string}[]): string | null {
  const word: Record<string, string> = {비슷: '평소와 비슷했', 오름: '평소보다 늘었', 내림: '평소보다 줄었'}
  const most = (key: 'population' | 'payment') => {
    const judged = statuses.map(s => s[key]).filter(s => s in word)
    return Object.keys(word).find(v => judged.filter(s => s === v).length * 2 > judged.length) ?? null
  }
  const p = most('population'), q = most('payment')
  const d = shortDay(date) + ' 밤'
  if (p && p === q) return `${d}, 사람도 결제도 대체로 ${word[p]}어요`
  if (p && q) return `${d}, 사람은 대체로 ${word[p]}고, 결제는 대체로 ${word[q]}어요`
  if (p) return `${d}, 사람은 대체로 ${word[p]}어요`
  if (q) return `${d}, 결제는 대체로 ${word[q]}어요`
  return null
}

// 첫 화면에서 바로 보이게 하는 «다시 보는 밤» 한 장. 행사 밤 하나를 골라 두고, 숫자는 자료에서 읽는다(자료에 없으면 안 그린다).
export const featured = {code: 'POI009', date: '2026-12-12', lead: '광화문 겨울 행사 첫 토요일 밤'}
function Featured() {
  const p = places.find(p => p.code === featured.code)
  const n = p?.nights.find(n => n.date === featured.date)
  if (!p || !n || n.metrics.population.ratio === null) return null
  return <section className="panel stack featured"><h2>다시 보는 밤 · {dateName(featured.date)}</h2>
    <p>{featured.lead}, {p.name} 사람은 앞선 같은 요일 밤 {n.metrics.population.nights}번과 비교해 <b>{pctText(n.metrics.population.ratio, true)}</b>({times(n.metrics.population.ratio)}).</p>
    <p className="note">행사 덕인지는 이 숫자만으로 알 수 없어요.</p>
    <a className="btn btn-main btn-block" href={url('/place/' + p.code, featured.date)+'&to=night'}>이 밤 {p.name} 자세히 보기</a>
    <a className="btn btn-block" href={url('/', featured.date)}>그 밤 {places.length}곳 모두 보기</a></section>
}

// 첫 화면 지도 해설(12/18 팀 "지도 기반 도슨트"). 타일·지형 없이 점만: 한강·구 경계를 지어 그리지 않는다.
const POP_WORD: Record<PopState, string> = {up: '늘었어요', same: '평소와 비슷', down: '줄었어요', hold: '판정 보류'}
const POP_ORDER: PopState[] = ['hold', 'same', 'down', 'up']
const geoPlaces: Record<string, {lat: number; lng: number}> = geo.places
const MAP_W = 320
/** 단순 등장방형 투영: 경도에 가운데 위도의 cos를 곱하고, 점 범위에 여백을 두고 맞춘다. */
export function project(points: {lat: number; lng: number}[], width = MAP_W, pad = 28) {
  const lats = points.map(p => p.lat), lngs = points.map(p => p.lng)
  const k = Math.cos((Math.min(...lats) + Math.max(...lats)) / 2 * Math.PI / 180)
  const minX = Math.min(...lngs) * k, maxX = Math.max(...lngs) * k, maxY = Math.max(...lats), minY = Math.min(...lats)
  // 남북이 더 길면 높이가 너비를 넘지 않게 맞추고 가로는 가운데로(휴대폰에서 지도가 화면을 다 먹지 않게)
  const s = (width - 2 * pad) / Math.max(maxX - minX, maxY - minY, 1e-9)
  const left = pad + ((width - 2 * pad) - (maxX - minX) * s) / 2
  return {height: Math.round((maxY - minY) * s + 2 * pad), at: (p: {lat: number; lng: number}) => ({x: left + (p.lng * k - minX) * s, y: pad + (maxY - p.lat) * s})}
}
const shortName = (name: string) => name.replace(/\(.*\)$/, '')
function NightMap({date, rows}: {date: string; rows: {p: Place; n: Night}[]}) {
  const pts = rows.flatMap(({p, n}) => geoPlaces[p.code] ? [{p, n, state: popState(n.metrics.population.status), both: bothUp(n)}] : [])
    .sort((a, b) => POP_ORDER.indexOf(a.state) - POP_ORDER.indexOf(b.state))
  if (!pts.length) return null
  const {height, at} = project(pts.map(({p}) => geoPlaces[p.code]))
  // 이름은 늘었음(사람만 온 밤 포함)인 곳만. 위에서부터 놓고, 같은 쪽 앞 이름과 겹치면 한 줄 아래로 민다.
  const placed: {x: number; y: number; end: boolean}[] = []
  const labels = pts.filter(({state}) => state === 'up').map(({p}) => ({p, ...at(geoPlaces[p.code])})).sort((a, b) => a.y - b.y).map(({p, x, y}) => {
    const end = x > MAP_W * 0.62
    let ly = y + 4
    while (placed.some(o => o.end === end && Math.abs(o.x - x) < 90 && Math.abs(o.y - ly) < 13)) ly += 13
    placed.push({x, y: ly, end})
    return <text key={p.code} className="map-label" x={end ? x - 10 : x + 10} y={ly} textAnchor={end ? 'end' : 'start'}>{shortName(p.name)}</text>
  })
  return <section className="panel stack docent" aria-labelledby="docent-title"><h2 id="docent-title">{rows.length}곳 지도 해설</h2>
    <svg className="night-map" viewBox={`0 0 ${MAP_W} ${height}`} role="group" aria-label={`${nightName(date)} ${pts.length}곳 사람 수 판정 지도`}>
      <rect className="map-bg" width={MAP_W} height={height} rx="8"/>
      {pts.map(({p, n, state, both}) => {
        const {x, y} = at(geoPlaces[p.code])
        const what = `${p.name} · 사람 ${POP_WORD[state]}${both ? ' · 결제도 같이 늘어남' : n.label === CANDIDATE ? ' · 결제는 늘지 않음' : ''}`
        // 12/18: 점은 보기만(누르는 곳 44px 규칙·팀 "동작은 심플하게"). 장소는 아래 목록에서 누른다
        return <g key={p.code} className={'dot dot-' + state} data-code={p.code} role="img" aria-label={what}>
          <title>{what}</title>
          {both && <circle className="ring" cx={x} cy={y} r="9.5"/>}
          <circle className="pt" cx={x} cy={y} r="6"/></g>
      })}
      {labels}</svg>
    <ul className="map-legend">{(['up', 'same', 'down', 'hold'] as const).map(s => <li key={s}><i className={'key-' + s}/>{POP_WORD[s]}</li>)}
      <li><i className="key-ring"/>테두리 진함 = 결제도 같이 늘어남</li></ul>
    <div className="docent-lines">{docent(places, date).map(line => <p key={line}>{line}</p>)}</div>
    <p className="note">점 색은 사람 수를 평소와 비교한 판정이에요. 점 위치는 서울시 실시간 도시데이터 장소 좌표예요. 장소 성적표는 아래 목록에서 눌러 보세요.</p>
    <a className="structure-link" href="#/data?to=structure">이 성적표의 구조 보기</a></section>
}

function LivePanel({place}: {place?: Place}) {
  const state = useLive()
  return <div className="recap live-score">
    <div role="status">{typeof location !== 'undefined' && location.protocol === 'file:'
      ? '저장본에서는 지금 값을 받을 수 없어요'
      : <LiveScores state={state} place={place}/>}</div>
    <p className="note">사람은 서울시 추정 인구예요. 한 카드사 결제 건수는 30분마다 그 순간의 숫자를 받아 둔 거라, 하루치를 모아 다음 날 아침에 비교해요.</p>
  </div>
}

export function LiveScores({state, place, now = new Date()}: {state: LiveState; place?: Place; now?: Date}) {
  if (state.state === 'loading') return <>지금 값을 받고 있어요</>
  if (state.state === 'fail') return <>갱신 실패 · 지금 값을 받지 못했어요</>
  const score = (p: Place) => liveScore(state.live.places[p.code]?.people, p.nights, now)
  if (place) {
    const s = score(place)
    return <>
      <strong>{s.value !== null && <>지금 {s.at} · {number(s.value, '명')} · </>}
        {s.ratio === null ? s.message : <>{pctShort(s.ratio)} · {s.verdict}</>}</strong>
      {s.ratio !== null && <p>평소는 지난 {WEEKDAYS[s.weekday]}요일 {s.count}번의 {s.slot}</p>}
    </>
  }
  const scores = places.map(score)
  const count = (label: string) => scores.filter(s => s.verdict === label).length
  const latestTime = places.flatMap((p,i) => {
    const time = state.live.places[p.code]?.people?.time
    return scores[i].value !== null && time ? [time] : []
  }).sort().at(-1)
  const messages = new Set(scores.flatMap(s => s.message ? [s.message] : []))
  const busiest = scores.flatMap((s,i) => s.ratio === null ? [] : [{p:places[i], ratio:s.ratio}])
    .sort((a,b)=>b.ratio-a.ratio).slice(0,3)
  return <>
    <strong>{latestTime && <>서울시 기준 · 지금 {clock(latestTime)} · </>}
      {busiest.length > 0 && <>{places.length}곳 중 평소보다 붐비는 곳 {count('늘었음')} · 비슷 {count('비슷')} · 줄었음 {count('줄었음')}</>}
    </strong>
    {busiest.length > 0 && <p>평소 대비 인구 배수가 큰 곳 · {busiest.map(({p,ratio})=>p.name+' '+times(ratio)).join(' · ')}</p>}
    {[...messages].map(m => {
      const n = scores.filter(s => s.message === m).length
      return <p key={m}>{m}{n < places.length && ` ${n}곳`}</p>
    })}
  </>
}

function Home({date}: {date: string}) {
  const rows = places.flatMap(p => {
    const n = p.nights.find(n => n.date === date)
    return n ? [{p,n}] : []
  })
  function list(items: typeof rows) {
    return <><div className="row-head"><span>장소</span><span>사람 수</span><span>카드 결제</span></div><ul className="rows">
      {items.map(({p,n}) => <li key={p.code}><a className="row" href={url('/place/' + p.code,date)+'&to=night'}>
        <span className="name">{p.name}<span className="sub">{summary(n)}</span></span>
        {(['population','payment'] as const).map(key =>
          <span className="v" key={key}>{nightRatio(n,key,true)}{direction(n.metrics[key].status)}</span>)}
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
    ? <>{label} 늘어난 곳 {t.up}(비교할 수 있던 {t.judged}곳 중)</>
    : <>{label}{label === '결제' ? '는' : '은'} 비교할 밤 부족</>
  const people = tally('population'), pay = tally('payment')
  const sentence = nightSentence(date, rows.map(({n}) => ({population: n.metrics.population.status, payment: n.metrics.payment.status})))
  // 12/17 디자인팀(1차 투표 390 첫 화면): 후보 칸은 비었을 때 24곳 목록 아래로(숨기지 않음, 화면정의서)
  const candidatePanel = <Panel><h2 id="candidates">사람은 늘었는데 결제는 늘지 않은 곳</h2><p>다음 행사 때 눈여겨볼 곳이에요.</p>
    {candidates.length ? list(candidates) : <p className="note">{everCandidate ? '이 밤에는 해당하는 곳이 없어요.' : `모은 ${data.meta.nights}밤 동안 기본 기준으로는 아직 없었어요. 장소 화면에서 비교 기준을 바꿔 볼 수 있어요.`}</p>}</Panel>
  const late = date === latest && isHomeLate(latest, new Date())
  const sample = url('/place/' + featured.code, featured.date)
  return <>
  <div className="intro"><img src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(logo)} height="48" alt="골목 성적표"/>
    <h1>연락 한 통이면, 다음 날 아침 우리 골목 성적표가 옵니다.</h1></div>
  <nav className="try-now" aria-label="직접 해 보기"><b>직접 해 보기</b>
    <a className="button" href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer">카톡 채널 열고 한 줄 보내기</a>
    <a className="button" href="#/hub?to=hub-free">사이트에서 한 줄 보내기(운영실)</a></nav>
  <LivePanel/>
  <section className="flow"><h2 id="flow-title">어떻게 돌아가나</h2>
    <div className="steps">
      <a className="flow-card" href="#/hub">① 연락 한 통<small>구현 · 카톡·웹</small><span className="flow-desc">상인회가 카톡 채널이나 사이트로 편한 말투로 보내요(문자·메일은 계획)</span></a>
      <a className="flow-card" href="#/hub">② 중개 서버 정리<small>구현 · 규칙+AI</small><span className="flow-desc">규칙으로 먼저 읽고, 애매한 말만 AI가 한 번 더 읽어 날짜·골목·해 본 일 칸으로 저장해요</span></a>
      <div><a className="flow-card" href="#/data">③ 채점<small>구현</small><span className="flow-desc">서울시 30분 자료로 평소보다 늘었나 봐요</span></a>
        <a href={sample+'&to=scoring'}>점수 매기는 법</a></div>
      <a className="flow-card" href={date===latest?'#/?to=all-places':url('/',date)+'&to=all-places'}>④ 다음 날 아침 성적표<small>구현 · 화면·카톡 버튼</small><span className="flow-desc">다음 날 아침 화면과 카톡 “어젯밤 성적표” 버튼으로 봐요(먼저 보내 주기는 계획)</span></a>
      <a className="flow-card" href="#/use">⑤ 쓰는 곳<small>구현</small><span className="flow-desc">시민 오늘 밤 안내, 기업·AI가 받는 자료, 서울시·금융과 쓰는 법(제안)</span></a>
    </div>
  </section>
  <section id="scorecard"><h2>{date !== latest ? '다시 보는 성적표' : late ? '최근 성적표' : '어젯밤 성적표'}</h2></section>
  <section className="recap">
    {sentence && <p className="night-sentence">{sentence}</p>}
    <p>{sentence ? <span>{date === latest ? '가장 최근 밤' : '다시 보는 밤'} · {rows.length}곳 · {count('사람', people)} ·</span>
      : <><span>{date === latest ? '가장 최근 밤' : '다시 보는 밤'} · {dateName(date)} ·</span>{' '}
      <span>{rows.length}곳 · {count('사람', people)} ·</span></>}{' '}
      <span>{count('결제', pay)}</span></p>
    <p className="note">평소는 앞선 같은 요일의 같은 시간대예요. 결제는 한 카드사의 건수로, 매출액이 아니에요.</p>
  </section>
  {late && <p role="status" className="warn">전날 밤 자료가 아직 안 들어왔어요. 지금 보이는 건 {nightName(latest)}이에요. 마지막으로 자료를 받은 때는 {data.meta.last}이에요.</p>}
  {candidates.length > 0 && candidatePanel}
  <Panel><h2 id="all-places">{rows.length}곳 전체 <span className="note">가나다순</span></h2><p>평소보다 몇 % 많은지(+) 적은지(−)</p>{list(rows)}</Panel>
  <details className="more-night"><summary>지도와 지난 밤 비교 보기</summary>
  <NightMap date={date} rows={rows}/>
  {date === latest && date !== featured.date && <Featured/>}
  <div className="grid grid-2"><div><Panel><p className="note">서울시 실시간 도시데이터는 지금 순간을 보여 줘서 지난 밤을 다시 볼 수 없어요. 그래서 {dateName(data.meta.first.slice(0,10)).replace(/ \S+요일$/,'')}부터 30분마다 모아 평소와 비교해요.</p><p>밤 10시부터 새벽 1시까지, 30분마다 본 값이에요.</p><p className="note">마지막으로 자료를 받은 때 {data.meta.last}</p></Panel>
    <Panel><h2>숫자 읽는 법</h2><p>평소보다 몇 % 많은지 적은지 보여 줘요. 옆의 작은 숫자는 평소의 몇 배인지예요. {thresholdText} 줄었다는 쪽은 평소가 이 밤보다 20% 많은 경우라 약 17%예요.</p></Panel>
    <Panel><h2>이 성적표로 정하는 일</h2><ul className="decide">
      <li>다음 행사를 같은 자리·같은 시간에 또 열지, 바꿀지</li>
      <li>사람은 왔는데 결제가 늘지 않은 골목에 영업을 늘려 볼지</li>
      <li>행사가 끝난 뒤 어느 주변 골목으로 안내할지</li></ul>
      <p className="note">행사 덕인지는 이 화면만으로 가릴 수 없어요. 행사를 연 골목과 열지 않은 주변 골목을 같은 밤에 나란히 비교해 보는 시범에서 가려 볼 계획이에요(방법은 시범 첫 주에 정해요).</p></Panel></div>
    <div><a className="btn" href={sample+'&to=report'}>성과 보고에 쓸 한 줄 보기</a>
    {candidates.length === 0 && candidatePanel}</div></div>
  </details>
  </>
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
// 그 밤 날씨(서울시 기록)와 사람 수 비교에 쓴 같은 요일 밤 가운데 비·눈 온 밤. 맥락만 보이고 까닭으로 말하지 않는다.
type Weather = {seen:number; wet:number; low:number|null; high:number|null} | null
const shortDate = (d: string) => `${Number(d.slice(5,7))}월 ${Number(d.slice(8))}일`
export function weatherInfo(p: Place, n: Night) {
  const w = (n as {weather?: Weather}).weather ?? null
  // 앞선 밤 날씨는 사람 수 비율이 나온 밤에만 붙인다(비교가 없던 밤에 «비교에 쓴»이라고 쓰지 않기). compared는 사람 수 비교에 쓴 밤이다.
  const days = n.metrics.population.ratio === null ? [] : ((n as {compared?: string[]}).compared ?? [])
  const wetDays = days.filter(d => ((p.nights.find(x => x.date === d) as {weather?: Weather} | undefined)?.weather?.wet ?? 0) > 0)
  if (!w) return null
  const temp = w.low === null || w.high === null ? '' : w.low === w.high ? ` · ${w.low}°C` : ` · ${w.low}~${w.high}°C`
  const tonight = w.wet > 0 ? `30분마다 본 ${w.seen}번 중 ${w.wet}번 비나 눈` : '비나 눈 없음'
  const before = days.length ? `사람 수 비교에 쓴 같은 요일 밤 ${days.length}번 중 비나 눈이 온 밤 ${wetDays.length}번${wetDays.length ? '(' + wetDays.map(shortDate).join(', ') + ')' : ''}` : ''
  const range = w.low === null || w.high === null ? '' : w.low === w.high ? `${w.low}°C` : `${w.low}~${w.high}°C`
  const sentence = (w.wet > 0 ? `그 밤 서울시 날씨 기록에는 30분마다 본 ${w.seen}번 중 ${w.wet}번 비나 눈이 있었어요.` : '그 밤 서울시 날씨 기록에는 비나 눈이 없었어요.')
    + (range ? ` 기온은 ${range}였어요.` : '')
    + (days.length ? ` 사람 수 비교에 쓴 같은 요일 밤 ${days.length}번 중 ${wetDays.length ? wetDays.length + '번(' + wetDays.map(shortDate).join(', ') + ')은 비나 눈이 왔어요.' : '비나 눈이 온 밤은 없었어요.'}` : '')
  return {tonight: tonight + temp, before, wet: w.wet > 0, wetBefore: wetDays.length, sentence}
}
/** 구청·서울시 성과 보고에 그대로 붙일 문단: 한 줄 설명 + 비교한 날·지표·출처(근거 카드 X01의 세 줄). 숫자는 화면 값 그대로. */
export function reportText(p: Place, n: Night) {
  // 비율이 없는 지표는 화면과 같은 이유(verdict)를 붙이고, «비교했어요»는 비율이 나온 지표에만 쓴다(감추지 않기).
  const line = (k: 'population'|'payment') => {
    const m = n.metrics[k], name = k === 'population' ? '사람 수' : '카드 결제 건수'
    return m.ratio === null ? `${name}는 비율을 내지 못했어요. ${verdict(n,k)}.`
      : `${name}는 앞선 같은 요일 밤 ${m.nights}번과 비교해 ${pctText(m.ratio, true)}(${times(m.ratio)}).`
  }
  const any = n.metrics.population.ratio !== null || n.metrics.payment.ratio !== null
  const wx = weatherInfo(p, n)
  return [
    `${nightName(n.date)}, ${p.name} 값이에요.`,
    line('population'), line('payment'),
    ...(any ? ['밤 10시부터 새벽 1시까지 30분마다 본 값끼리 비교했어요.'] : []),
    '사람 수는 서울시 추정 범위의 가운데 값이라 방문객 수와 같지 않고, 카드 결제는 한 카드사의 건수라 매출액이 아니에요.',
    `출처는 ${data.meta.source}이고, ${data.meta.first}부터 ${data.meta.last}까지(서울 시각) 모았어요.`,
    ...(wx ? [wx.sentence] : []),
    ...(any ? ['행사 덕인지는 이 숫자만으로 알 수 없어요.'] : []),
  ].join('\n')
}
function ReportPanel({p,n,changed}: {p:Place;n:Night;changed:boolean}) {
  const [done,setDone]=useState('')
  const text = reportText(p,n)
  function copy() {
    const fallback = () => setDone('복사하지 못했어요. 위 글을 길게 눌러 직접 복사해 주세요.')
    try { navigator.clipboard.writeText(text).then(()=>setDone('복사했어요. 보고서에 붙여 넣으세요.'), fallback) } catch { fallback() }
  }
  return <Panel><h2 id="report">성과 보고에 붙일 문장</h2><p className="note">구청·서울시 보고서에 그대로 붙이는 문단이에요. 비교한 날, 무엇을 셌는지, 출처가 함께 들어가요. 정해진 틀로 만든 문장이에요.</p>
    {changed ? <p className="warn">비교 기준을 바꾼 상태예요. 보고용 문장은 기본 기준으로 돌린 뒤에 복사하세요.</p>
    : <><blockquote className="report">{text.split('\n').map(line=><p key={line}>{line}</p>)}</blockquote>
    <button className="btn btn-main" onClick={copy}>보고서에 붙일 문장 복사</button><p role="status">{done}</p></>}</Panel>
}
function PolicyPanel({hits, title}: {hits: PolicyHit[]; title: string}) {
  if (!hits.length) return null
  return <Panel><h2>{title}</h2><p className="note">서울시가 발표한 제도를 정해진 규칙으로 골라 붙였어요. 발표·보도 때 내용이라 지금도 그대로인지는 출처에서 확인해 주세요. 제도가 이 골목 숫자를 바꿨다는 뜻은 아니에요.</p>
    <ul className="policies">{hits.map(({policy: x, why}, i) => <li key={x.card}>{why !== hits[i-1]?.why && <p className="kicker">{why}</p>}<strong>{x.name}</strong> <span className="note">· {x.who}에게</span><br/>
    {x.line}<br/><a href={x.url} target="_blank" rel="noopener noreferrer">출처 {x.source} · {x.date} (새 창)</a></li>)}</ul></Panel>
}
function WeatherNote({p,n}:{p:Place;n:Night}) {
  const wx = weatherInfo(p, n)
  if (!wx) return <p className="note">이 밤 날씨 기록이 없어요.</p>
  return <p className="note weather">날씨(서울시 기록, 밤 10시~새벽 1시) · {wx.tonight}{wx.before ? <> · {wx.before}</> : null}. 날씨는 함께 볼 맥락이고, 늘고 줄어든 까닭을 말해 주지는 않아요.</p>
}
function Detail({p,selected,showScoring}: {p:Place;selected:Night;showScoring:boolean}) {
  const [settings, setSettings] = useState(defaults)
  const changes = [
    settings.up !== defaults.up && `늘었다고 보는 기준 ${upText(settings.up)}`,
    settings.down !== defaults.down && `줄었다고 보는 기준 ${downText(settings.down)}`,
    settings.limit !== defaults.limit && `같은 요일 밤 ${settings.limit}번`,
  ].filter((c): c is string => Boolean(c))
  const nights = changes.length ? p.nights.map(night => ({
    ...night, ...rejudge(night, p.nights, settings)
  })) : p.nights
  const n = nights.find(night => night.date === selected.date)!
  const resultChanged = changes.length > 0 && nights.some((night, i) =>
    night.label !== p.nights[i].label || JSON.stringify(night.metrics) !== JSON.stringify(p.nights[i].metrics))
  const banner = ruleBanner(changes, resultChanged)
  return <><LivePanel place={p}/>{banner && <p className="warn rule-warning" role="status">{banner}</p>}
    <Profile code={p.code}/>
    <Sangga code={p.code}/>
    <SangkwonSales code={p.code}/>
    <div className="grid grid-2b" id="night"><div><Panel><p className="kicker">{nightName(n.date)}</p><h1>{p.name}</h1><p className="big">{summary(n)}</p>
    <div className="pair">{(['population','payment'] as const).map(k=><div key={k}><p>{k==='population'?'사람 수':'카드 결제 건수'}</p><p className="huge">{n.metrics[k].ratio === null ? nightRatio(n,k) : bigRatio(n.metrics[k].ratio)}</p>
    <p className="note">{verdict(n,k)} · 30분마다 본 값 {n.metrics[k].used}개로 비교 · 앞선 같은 요일 밤 {n.metrics[k].nights}번</p></div>)}</div>
    <WeatherNote p={p} n={n}/>
    </Panel>
    <Panel><Scoring night={n} nights={p.nights} settings={settings} open={showScoring}/></Panel>
    <Panel><h2>비교 기준 바꿔 보기</h2>
    <div className="thresholds">{(['up','down'] as const).map(key => <label key={key}>{key === 'up' ? '늘었다고 보는 기준' : '줄었다고 보는 기준'} <select
      value={settings[key]} onChange={e => setSettings({...settings, [key]:Number(e.target.value)})}>
      {(key === 'up' ? [1.1, defaults.up, 1.3, 1.5] : [0.7, defaults.down, 0.9, 0.95]).map(value =>
        <option key={value} value={value}>{key === 'up' ? upText(value) : downText(value)}{value === defaults[key] ? ' (기본)' : ''}</option>)}</select></label>)}</div>
    <p>비교할 같은 요일 밤 수</p><div className="seg">{([1,2,3] as const).map(limit =>
      <button key={limit} aria-pressed={settings.limit === limit} onClick={() => setSettings({...settings, limit})}>{limit}번</button>)}</div>
    <button className="btn" disabled={!changes.length} onClick={() => setSettings(defaults)}>기본값으로</button></Panel>
    <Panel><h2>30분마다 본 값</h2><div className="legend"><span><i className="now"/>이 밤</span><span><i className="base"/>평소</span><span><i className="gap"/>값 없음</span></div>
    <Chart n={n} metric="population"/><Chart n={n} metric="payment"/><SlotTable slots={n.slots}/></Panel></div><div>
    <Panel><h2>서울시 예보와 실제</h2><p>사람 수 예상이 실제와 어긋난 정도(평균) · 서울시 예보 {number(n.error[0],'%')} · 지난주 같은 시각 값 {number(n.error[1],'%')}</p>
    {[...new Set(n.forecast.map(f=>f.issue))].filter(t=>t && t!=='15:00').map(t=><p key={t}>{t} 예보 기준</p>)}
    <table><caption>정각에 본 사람 수 (명)</caption><thead><tr>{['시각','서울시 예보','지난주','실제'].map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{n.forecast.map(f=><tr key={f.time}><td>{f.time}</td><td>{number(f.city)}</td><td>{number(f.prior)}</td><td>{number(f.actual)}</td></tr>)}</tbody></table></Panel>
    <ReportPanel p={p} n={n} changed={changes.length > 0}/>
    <PolicyPanel hits={policiesFor(p.code)} title="이 골목과 닿는 서울시 제도"/>
    <Panel><h2>이 골목의 밤들</h2>{nights.map(other=><a className="history" href={url('/place/'+p.code,other.date)} key={other.date} aria-current={other.date===n.date?'page':undefined}>
    <span>{nightName(other.date)} · {summary(other)} {guided(p.code,other.date) && '· 안내한 밤 '+guided(p.code,other.date)}
    <span className="night-values">사람 {nightRatio(other,'population',true)} · 결제 {nightRatio(other,'payment',true)}</span></span></a>)}</Panel></div></div></>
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
  // 하루 한 번 아침에 갱신하는 앱이라, 첫 화면과 같은 기준(서울 새벽 3시가 지났는데 전날 밤 자료가 없을 때)으로만 띄운다(12/17: 3시간 기준이면 04:13 갱신 뒤 08:00 투표 때 늘 뜸).
  const stale = recent && isHomeLate(latest, new Date())
  return <>{(stale || late) && <p role="status" className="warn">새 자료가 한동안 안 들어왔어요. 마지막으로 받은 때는 {data.meta.last}이에요. 아래는 그때까지 받은 값이에요.</p>}
    <div className="grid grid-2"><div><Panel><h1>방문객 안내</h1><p className="lead">행사 끝나고 어디로 가면 좋을까</p>
    <p className="kicker">행사장</p><div className="seg">{data.guide.venues.map(v=><button key={v} aria-pressed={v===venue} onClick={()=>{setVenue(v);setMessage('')}}>{nameOf(v)}</button>)}</div>
    <p className="kicker">행사 끝나는 시각</p><div className="seg">{times.slice(0,6).map(t=><button key={t} aria-pressed={!custom && t===time} onClick={()=>{setTime(t);setCustom(false);setMessage('')}}>{t}</button>)}<button aria-pressed={custom} onClick={()=>setCustom(true)}>직접 입력</button></div>
    {custom && <input aria-label="직접 입력할 종료 시각" type="time" value={time} onChange={e=>{setTime(e.target.value);setMessage('')}}/>}
    <label>어느 밤 자료로 볼까 <select value={recent?'recent':date} onChange={e=>{window.location.hash=e.target.value==='recent'?'#/guide':url('/guide',e.target.value)}}><option value="recent">가장 최근 밤으로 보기</option>{Object.keys(schedule).reverse().map(d=><option key={d} value={d}>{d===latest?'가장 최근 밤 · ':''}{nightName(d)}</option>)}</select></label>
    <p className="note">30분마다 모아 둔 실시간 도시데이터로 봐요.</p></Panel>
    <Panel><h2>이날 {nameOf(venue)} 행사</h2><p>{events.join(' · ') || missing}</p><p className="note">서울시 자료에는 행사 종료 시각이 없어 직접 골라요.</p></Panel>
    <Panel><h2>서울시 문화행사 정보 · {nameOf(venue)} {culture.radius}m 안, 그날 기간 중인 행사</h2>{venue in culture.venues ? (()=>{const list=culture.venues[venue].filter(e=>e.start<=date && date<=e.end)
      return list.length ? <ul className="culture">{list.map(e=><li key={e.title+e.start}><strong>{e.title}</strong><br/>{e.place} · 행사시간 “{e.time || '원문에 없음'}” · {e.start}~{e.end}</li>)}</ul> : <p>이날 {culture.radius}m 안에 기간 중인 행사가 없어요.</p>})()
      : <p>문화행사 정보에서 이 행사장 기준 좌표를 찾지 못해 붙이지 않았어요.</p>}
    <p className="note">낮 행사도 함께 나와요. 행사시간 글은 원문 그대로이고, 끝나는 시각은 글을 보고 직접 골라요. 목록은 받은 날 기준이라 지난 밤에 실제 열린 행사와 다를 수 있어요. {culture.source}</p></Panel>
    <PolicyPanel hits={[{policy: POLICIES.P07, why: '행사장 주변 골목을 안내하는 화면이라 붙였어요'}, ...policiesFor(venue)]} title={`${nameOf(venue)} 행사와 닿는 서울시 제도`}/></div>
    <div><h2>{nearest}에 갈 만한 주변 골목 {rows.length}곳 · {nightName(date)} 값</h2><p className="note">서울시가 정한 혼잡도가 낮은 곳 먼저, 같으면 카드 결제 건수가 많은 곳 먼저예요.{rows.length > 1 ? ' 밤에는 주변 골목이 대개 모두 “여유”라 결제 건수 순이 돼요.' : ''} 지금 값이 아니라 고른 밤 그 시각 값이에요.</p>
    {rows.some(r=>r.late) && <p className="warn">늦게 들어온 결제 값이 있어요. 줄마다 적힌 시각을 확인해 주세요.</p>}
    {rows.map(r=><Panel key={r.code}><a className="history" href={url('/place/'+r.code,date)}>{nameOf(r.code)}</a>
    <div className="pair"><div><p className="kicker">혼잡도</p><strong>{r.level || missing}</strong><p>{number(r.people,'명')}</p></div>
    <div><p className="kicker">30분마다 본 카드 결제 건수</p><strong>{number(r.pay,'건')}</strong><p>{r.typical === null ? '평소 값 없음(비교할 밤 부족)' : '평소 같은 때 '+number(r.typical,'건')}</p></div></div><p className="note">서울시 자료 시각 · 사람 {r.populationTime ?? missing} · 결제 {r.paymentTime ?? missing}</p>
    <button className="btn btn-main" onClick={()=>save(r.code)}>{guided(r.code,date) === time ? "안내함" : "여기로 안내"}</button></Panel>)}<p role="status">{message}</p></div></div></>
}
export function LiveLine({lp, now}: {lp: LivePlace | undefined; now: Date}) {
  const p = lp?.people ?? null, c = lp?.commerce ?? null
  if (!p && !c?.level) return <span className="now">지금 값 없음</span>
  const parts: string[] = []
  if (p) parts.push(`혼잡도 “${p.level ?? '값 없음'}”` + (middle(p.min,p.max) === null ? '' : ` 약 ${number(middle(p.min,p.max),'명')}`))
  // 상권 값은 사람 값보다 늦게 오는 일이 많아(DDP 밤에 2시간 넘게 늦은 적 110번) 따로 본다
  if (c?.level && !isStale(c.time, now)) parts.push(`상권 “${c.level}”` + (c.time && p?.time && c.time.slice(0,16) !== p.time ? `(${clock(c.time)} 값)` : ''))
  else if (c?.level) parts.push('상권 값이 늦어요')
  const one = forecastAtOne(p)
  if (one && one.people !== null) parts.push(`서울시 예측 새벽 1시 약 ${number(one.people,'명')}`)
  const stale = p ? isStale(p.time, now) : isStale(c?.time ?? null, now)
  if (!p && stale) return <span className="now">지금 값 없음 · 상권 값이 늦어요</span>
  const at = clock(p?.time ?? c?.time ?? null)
  return <span className="now">지금 값{at ? `(서울시 ${at})` : ''} · {parts.join(' · ')}{stale ? ' · 서울시 값이 오래됐어요' : ''}</span>
}
function liveStatus(ls: LiveState) {
  if (ls.state === 'loading') return '서울시 지금 값을 받는 중이에요.'
  if (ls.state === 'fail') return '지금 값을 받지 못했어요. 아래는 지난 같은 요일 보통 모습만 보여요.'
  return '“지금” 줄은 서울시 실시간 도시데이터를 이 사이트 서버가 받아 온 값이에요(같은 값을 5분 동안 함께 써요). 서울시가 사람 수를 고친 시각을 줄마다 적었어요.'
}
export function Tonight({liveState, now: nowProp}: {liveState?: LiveState; now?: Date}) {
  const fetched = useLive()
  const ls = liveState ?? fetched
  const now = nowProp ?? new Date()
  const start = tonightNow(now)
  const [weekday,setWeekday]=useState(start.weekday)
  const [time,setTime]=useState(start.time)
  const [order,setOrder]=useState<Order>('shops')
  const rows = tonight(places, weekday, time, order, data.allday as Allday)
  const nights = Math.max(0, ...rows.map(r=>r.nights))
  const day = WEEKDAYS[weekday] + '요일'
  return <div className="grid grid-2"><div><Panel><h1>오늘 밤 어디 갈까</h1><span>지난 같은 요일 밤 모습</span><a className="btn" href="#/guide">행사 끝난 뒤 갈 만한 주변 골목 보기</a>
    <p className="lead">지난 {day} 밤 {nights}번을 모아 본 보통 모습이에요. 서울시 상권 현황(한산한·보통·바쁜·분주한)으로 그 골목이 자기 평소보다 결제가 많은지를, 사람 수로 새벽 1시까지 얼마나 머무는지를 봐요.</p>
    <p className="kicker">요일</p><div className="seg">{WEEKDAYS.map((w,i)=><button key={w} aria-pressed={i===weekday} onClick={()=>setWeekday(i)}>{w}{i===start.weekday?' · 오늘':''}</button>)}</div>
    <p className="kicker">시각</p><div className="seg">{SLOTS.map(t=><button key={t} aria-pressed={t===time} onClick={()=>setTime(t)}>{t}</button>)}</div>
    <p className="kicker">먼저 볼 곳</p><div className="seg">{([['shops','평소보다 바쁜 곳'],['late','늦게까지 머무는 곳'],['quiet','한산한 곳']] as const).map(([k,label])=><button key={k} aria-pressed={order===k} onClick={()=>setOrder(k)}>{label}</button>)}</div>
    <p className="note">오늘 밤 실제와 다를 수 있어요. 행사가 있는 밤은 보통 모습과 다를 수 있어요.</p>
    {showLive(ls, weekday, start.weekday) && <p className="now weather-now">{weatherNow(ls.live.weather, now)}</p>}
    <p className="note" role="status">{liveStatus(ls)} 원본은 <a href="https://data.seoul.go.kr/SeoulRtd/">서울시 실시간 도시데이터</a>에서도 볼 수 있어요.</p></Panel></div>
    <div><h2>{day} {time} · {rows.length}곳</h2>
    <ul className="rows tonight">{rows.map(r=><li key={r.code}><a className="row" href={r.lastDate ? url('/place/'+r.code, r.lastDate) : '#/'}>
      <span className="name">{r.name}<span className="sub">{r.commerce ? `상권 “${r.commerce}”(${r.commerceSeen}번 중 ${r.commerceCount}번) · ` : '상권 값 없음 · '}{r.stay === null ? '새벽 1시 값 없음' : time === '01:00' ? '새벽 1시 값' : `새벽 1시의 추정 인구는 ${time}의 ${r.stay}%예요`}{r.level && r.level !== '여유' ? ` · 혼잡도 “${r.level}”(${r.seen}번 중 ${r.levelCount}번)` : ''}</span>{showLive(ls, weekday, start.weekday) && <LiveLine lp={ls.live.places[r.code]} now={now}/>}</span>
      <span className="v">{r.people === null ? missing : '보통 약 ' + number(Math.round(r.people), '명')}</span>
    </a></li>)}</ul>
    <p className="note">사람 수는 지난 같은 요일 밤들의 가운데 값이에요(서울시 추정 범위의 가운데 값). 이 비율은 같은 요일 밤마다 {time} 사람 수 대비 새벽 1시 사람 수를 구해 그 가운데 값을 쓴 거예요. “상권”은 서울시 실시간 도시데이터의 상권 현황이에요. 한 카드사 결제 금액을 그 장소의 최근 4주 평균 결제 금액(가장 적은 때~가장 많은 때)과 비교해 정한 단계라, 장소끼리 크기를 비교하는 값이 아니라 “자기 평소보다” 바쁜지를 뜻해요. 서울시가 정한 혼잡도가 “여유”가 아닌 곳만 따로 적었어요. 장소를 누르면 가장 최근 {day} 밤을 자세히 봐요.</p></div></div>
}

/** 지원사업 계획서 목표 칸 ↔ 골목 성적표 칸(structure.ts). 보기 전용, 누르는 것 없음 */
export function Structure() {
  return <section className="panel stack structure" aria-labelledby="structure-title"><h2 id="structure-title">{STRUCTURE_TITLE}</h2>
    <p>{STRUCTURE_LEAD}</p>
    <div className="st-head" aria-hidden="true"><span>지원사업 계획서 칸</span><span>골목 성적표</span></div>
    <ol className="st-rows">{structureRows(places).map(r => <li key={r.form} className={'st-row ' + (r.ready ? 'st-ready' : 'st-pilot')}>
      <div><span className="st-k">지원사업 계획서 칸</span><p className="st-form">{r.form}</p></div>
      <div><span className="st-k">골목 성적표 · {r.ready ? READY : PILOT}</span><p className="st-ours">{r.ours}</p>
        <p className="st-value">{r.ready ? r.value : PILOT_EMPTY}</p></div></li>)}</ol>
    <p className="note">{STRUCTURE_SOURCE}</p></section>
}

function About() {
  return <><Structure/><div className="grid grid-2"><div><Panel><h1>자료와 한계</h1><h2>어디서 온 숫자인가</h2><p>{data.meta.source}예요. 장소마다 사람 수와 카드 결제 건수를 30분마다 모았어요.</p><p>방문객 안내의 행사 목록은 아래 자료에서 가져왔어요. {culture.source}</p></Panel>
    <Panel><h2>언제, 얼마나 모았나</h2><p className="big">{places[0].nights.length}밤 · {places.length}곳</p><p>{data.meta.first} ~ {data.meta.last}(서울 시각)</p>
    <p>밤 10시~새벽 1시에 30분마다 받는 사람 수 가운데 못 받은 것 {data.meta.missing}번 ({data.meta.missingPercent}%)</p></Panel></div><div><Panel><h2>이 숫자로 말할 수 없는 것 세 가지</h2><ol>
    <li>카드 결제는 매출액이 아니에요. 한 카드사의 건수예요.</li><li>30분마다 본 카드 결제 건수로 밤 전체 거래량을 알 수는 없어요.</li>
    <li>비교할 같은 요일 밤이 아직 적어요. {thresholdText}</li></ol><p>사람 수는 서울시 추정 범위의 가운데 값이에요.</p></Panel>
    <Panel><h2>사전 준비와 현장 작업</h2><p>미리 모은 자료로 성적표를 만들었어요. 현장 안내 기록은 이 기기에 저장해요.</p><a className="btn" href={typeof window === "undefined" ? "index.html" : window.location.href.split("#")[0]} download="골목-성적표.html">저장해 둔 사본 받기</a></Panel></div></div></>
}
function canonical(hash:string) {
  return hash.replace(/^#\/(try|about)(?=\?|$)/, (_,route)=>route==='try'?'#/hub':'#/data')
}

export function Screen({hash}: {hash:string}) {
  const [path,query]=(canonical(hash).slice(1)||'/').split('?')
  const params=new URLSearchParams(query)
  const p=places.find(p=>path==='/place/'+p.code)
  const raw=params.get('night')
  const date=raw===null?latest:raw.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')
  const n=p?.nights.find(n=>n.date===date)
  const state=params.get('state')
  let body
  let home = false
  if(state==='loading') body=<Panel><p aria-busy="true">자료를 여는 중이에요.</p><div className="skel tall"/></Panel>
  else if(state==='error') body=<Panel><p role="alert">자료를 읽지 못했어요.</p><a className="btn" href={'#'+path}>다시 열기</a></Panel>
  else if(state==='empty' || (!Object.hasOwn(schedule,date) && path!=='/data' && path!=='/tonight' && path!=='/hub' && path!=='/use')) body=<Panel><h2>이 밤의 자료가 없어요</h2>{missing}<a className="btn" href="#/">가장 최근 밤 보기</a></Panel>
  else if(path==='/') { body=<Home date={date}/>; home=true }
  else if(path==='/guide') body=<Guide key={date} date={date} recent={raw===null} late={state==='late'}/>
  else if(path==='/use') body=<Use featured={featured} words={POP_WORD}/>
  else if(path==='/data') body=<><DataPage/><div id="structure"><h2>모르는 것과 자료의 한계</h2><About/></div></>
  else if(path==='/tonight') body=<Tonight/>
  else if(path==='/report') body=<Report key={query} params={params}/>
  else if(path==='/week') body=<Week/>
  else if(path==='/hub') body=<Hub play={params.get('play')!=='0'} step={params.get('step')} me={params.get('me')}/>
  else if(p && n) body=<Detail key={p.code} p={p} selected={n} showScoring={params.get("to")==="scoring"}/>
  else body=<Panel><h1>이 주소의 화면을 찾지 못했어요</h1></Panel>
  const office = path==='/report'||path==='/week'||path==='/hub'||path==='/data'
  const active = office?'/hub':path==='/guide'?'/tonight':p?'/':path
  return <>
    <nav className="site-nav" aria-label="주 메뉴"><div>
      {Object.entries({'/':'성적표','/tonight':'오늘 밤','/hub':'운영실','/use':'자료 받기'}).map(([route,label])=>
        <a key={route} href={'#'+route} aria-current={active===route?'page':undefined}>{label}</a>)}
    </div></nav>
    {!home && (p||path==='/') && <header className="top"><div className="top-in">
      <a className="brand" href={p?url('/',date):'#/'}>‹ 목록</a><span>{p?.name}</span></div></header>}
    <main className="wrap">
      {office && <div className="office">운영실: 받은 연락이 정리되는 곳 · 여기서 직접 한 줄 보내 볼 수 있어요
        <nav aria-label="운영실"><a href="#/hub" aria-current={path==='/hub'?'page':undefined}>받은 연락함</a>
          <a className="week-link" href="#/week" aria-current={path==='/week'?'page':undefined}>일주일 돌려 보기</a>
          <a href="#/data" aria-current={path==='/data'?'page':undefined}>자료와 채점 기준</a>
          <a href="#/report" aria-current={path==='/report'?'page':undefined}>보고서</a></nav></div>}
      {body}<footer className="source"><p>{data.meta.citation}</p><p>이 화면은 “서울특별시 공공데이터”(서울 열린데이터광장, 공공누리 제1유형)와 소상공인시장진흥공단 상가(상권)정보(공공데이터포털)를 사용한 결과예요. <a href="#/data">쓴 자료 전부</a></p></footer>
    </main></>
}
function subscribe(update:()=>void) {
  window.addEventListener('hashchange',update)
  return ()=>window.removeEventListener('hashchange',update)
}
/** 화면이 바뀌면 어디로 스크롤할지(검토_첫인상_1217b 1·3번). 같은 화면에서 밤·기준만 바꾸면 그대로, 다른 화면이면 맨 위, to=칸 이름이 있으면 그 칸. */
export function scrollTarget(prevPath: string | null, hash: string): 'top' | 'stay' | string {
  const [path, query = ''] = (hash.slice(1) || '/').split('?')
  const to = new URLSearchParams(query).get('to')
  if (to) return to
  return prevPath === path ? 'stay' : 'top'
}
export function App() {
  const hash = useSyncExternalStore(subscribe,()=>window.location.hash)
  const prev = useRef<string | null>(null)
  useEffect(() => {
    if (canonical(hash)!==hash) {
      window.location.replace(canonical(hash))
      return
    }
    const target = scrollTarget(prev.current, hash)
    prev.current = (hash.slice(1) || '/').split('?')[0]
    if (target === 'top') window.scrollTo(0, 0)
    else if (target !== 'stay') document.getElementById(target)?.scrollIntoView()
  }, [hash])
  return <Screen hash={hash}/>
}

/** 손잡이를 하나라도 바꾸면 늘 «공식 판정 아님» 띠(종합_1215 4번). 결과가 기본과 같으면 그 사실만 덧붙인다. */
export function ruleBanner(changes: string[], resultChanged: boolean): string | null {
  if (!changes.length) return null
  return `기본 기준이 아니에요 — 바꾼 값: ${changes.join(' · ')}` + (resultChanged ? '' : ' (이 장소는 결과가 기본과 같아요)')
}
