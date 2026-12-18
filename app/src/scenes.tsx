/**
 * S-006 시범 미리보기의 다섯 장면(12/18 밤 팀 확인: 왜 어려운가 → 어떻게 모으나 → 쌓이며 구조화 → 기준 → 세 화면).
 * 애니메이션은 CSS만 쓰고(새 라이브러리 없음), 끝 모습이 기본 모습이라 움직임 줄이기 설정이면 끝 모습만 보인다.
 * 숫자는 scorecard.json에서만 읽고, 기준선은 data.meta.thresholds(prep/score.py RULES)에서 읽는다.
 * 예시 입력이 들어가는 장면(②③⑤)에는 시연용 경고를 늘 보인다. 저장하지 않는다.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import data from './data/scorecard.json'
import { verdictText } from './verdict'
import { TagChip } from './story'

export type Pick = { code: string; date: string; line: string; kind: string; time: string | null; rows: { place: string; date: string; kind: string; time: string | null }[] }

export const SCENES = [
  { key: 'why', title: '정보는 흩어지고, 늦고, 그 밤 숫자와 붙지 않아요' },
  { key: 'how', title: '카톡 한 줄을 칸으로 나눠 받으려 해요' },
  { key: 'stack', title: '한 줄씩 쌓이면 골목 × 밤 표가 채워져요' },
  { key: 'rule', title: '기준은 하나, 평소 같은 요일 밤과 비교' },
  { key: 'three', title: '같은 기록이 세 곳에서 다르게 쓰여요' },
] as const
export const SCENE_MS = 20000
/** 판단 보류 기준: 30분 값 7번 중 이보다 적게 오면 보류(prep/score.py night_metric, rejudge.ts와 같은 값) */
export const HOLD_MIN = 4
export const [LOW, HIGH] = data.meta.thresholds as [number, number]
const labels: Record<string, string> = data.meta.labels
const places = data.places
const signed = (r: number) => (r >= 1 ? '+' : '−') + Math.round(Math.abs(r - 1) * 100) + '%'
const dayName = (date: string) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(date))
const delay = (ms: number): CSSProperties => ({ animationDelay: ms + 'ms' })
const band = (status: string) => status === '오름' ? 'up' : status === '내림' ? 'down' : status === '비슷' ? 'same' : status.startsWith('판단 보류') ? 'hold' : 'none'
const BAND_NAME: Record<string, string> = { up: '늘었음', same: '비슷', down: '줄었음', hold: '보류', none: '비교할 밤·값 부족' }
type Metric = { status: string; count: number; ratio: number | null; nights: number }

function Why() {
  return <div className="scn-why">
    <div className="why-stage" aria-hidden="true">
      <span className="why-chip c1">한글 보고서</span><span className="why-chip c2">메모</span><span className="why-chip c3">전화</span>
      <span className="why-box">그 밤 숫자</span>
    </div>
    <ul className="why-list">
      <li style={delay(600)}><b>흩어짐</b>해 본 일은 상인회 머릿속과 한글 보고서에</li>
      <li style={delay(1400)}><b>늦음</b>달빛야장 현장조사도 두 달짜리 용역</li>
      <li style={delay(2200)}><b>안 붙음</b>그 밤 숫자와 같은 줄에 없음 · 남기는 공개 서식·시스템은 찾지 못함</li>
    </ul>
  </div>
}

function How({ pick }: { pick: Pick }) {
  const place = places.find(p => p.code === pick.code)!
  const fields: [string, string][] = [['날짜', dayName(pick.date) + ' 밤'], ['골목', place.name], ['해 본 일', pick.kind], ['시각', pick.time ?? '말에 없음']]
  return <div className="scn-how">
    <div className="how-bubble"><span className="bubble-who">{place.name} 상인회 · 예시</span><p className="bubble">{pick.line}</p></div>
    <div className="how-arrow" aria-hidden="true">→</div>
    <dl className="how-fields">{fields.map(([k, v], i) => <div key={k} className="how-field" style={delay(500 + i * 450)}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="scn-tag">시범에서는 AI가 이 정리를 돕고 사람이 확인 <TagChip tag="계획"/></p>
  </div>
}

function Stack({ pick }: { pick: Pick }) {
  const cols = Math.min(14, ...places.map(p => p.nights.length))
  const examples = new Set([pick.code + pick.date, ...pick.rows.map(r => (places.find(p => p.name === r.place)?.code ?? '') + r.date)])
  return <div className="scn-stack">
    <div className="grid-wrap" role="img" aria-label={`${places.length}곳 × 최근 ${cols}밤, 사람 수를 평소 같은 요일 밤과 비교한 판정`}>
      {places.map((p, r) => <div key={p.code} className="g-row">
        <span className="g-name">{p.name}</span>
        {p.nights.slice(0, cols).reverse().map((n, c) => {
          const b = band(n.metrics.population.status), mark = examples.has(p.code + n.date)
          return <span key={n.date} className={'g-cell b-' + b + (mark ? ' g-mark' : '')} style={delay((r * cols + c) * 12)} title={`${p.name} ${n.date} ${BAND_NAME[b]}`}>{mark && <i className="g-pin" style={delay(places.length * cols * 12 + 300)}>예시</i>}</span>
        })}</div>)}
    </div>
    <p className="g-axis">← 오래된 밤 · 최근 밤 →</p>
    <ul className="g-legend">{['up', 'same', 'down', 'hold', 'none'].map(b => <li key={b}><i className={'g-cell b-' + b}/>{BAND_NAME[b]}</li>)}<li><i className="g-cell g-mark"/>상인회 한 줄(예시)</li></ul>
    <p className="scn-note">색은 실제 자료(사람 수 판정)이고, ‘예시’ 표시만 시연용이에요. 한 줄이 들어오면 그 칸이 “해 본 일 + 그 밤 결과” 한 줄이 돼요.</p>
  </div>
}

function Rule({ pick }: { pick: Pick }) {
  const place = places.find(p => p.code === pick.code)!
  const night = place.nights.find(n => n.date === pick.date)!
  const lo = 0.5, hi = 1.6, x = (r: number) => ((Math.min(hi, Math.max(lo, r)) - lo) / (hi - lo)) * 1000
  const dots = ([['사람', night.metrics.population], ['결제', night.metrics.payment]] as [string, Metric][])
  return <div className="scn-rule">
    <svg viewBox="0 0 1000 150" className="ruler" role="img" aria-label={`기준선: 평소보다 ${signed(HIGH)} 이상이면 늘었음, ${signed(LOW)} 이하면 줄었음, 사이는 비슷`}>
      <rect x="0" y="60" width={x(LOW)} height="34" className="rb-down"/>
      <rect x={x(LOW)} y="60" width={x(HIGH) - x(LOW)} height="34" className="rb-same"/>
      <rect x={x(HIGH)} y="60" width={1000 - x(HIGH)} height="34" className="rb-up"/>
      <text x={x(LOW) / 2} y="84" className="rb-t">줄었음</text>
      <text x={(x(LOW) + x(HIGH)) / 2} y="84" className="rb-t">비슷</text>
      <text x={(x(HIGH) + 1000) / 2} y="84" className="rb-t">늘었음</text>
      <line x1={x(1)} x2={x(1)} y1="52" y2="102" className="rb-mid"/>
      <text x={x(1)} y="130" className="rb-k">평소</text>
      <text x={x(LOW)} y="130" className="rb-k">{signed(LOW)}</text>
      <text x={x(HIGH)} y="130" className="rb-k">{signed(HIGH)}</text>
      {dots.map(([name, m], i) => m.ratio === null ? null :
        <g key={name} className="rb-dot" style={delay(700 + i * 900)}><circle cx={x(m.ratio)} cy={i ? 40 : 22} r="11" className={i ? 'd-pay' : 'd-pop'}/>
          <text x={x(m.ratio)} y={i ? 44 : 26} dx="18" className="rb-dl">{name} {signed(m.ratio)}</text></g>)}
    </svg>
    <ul className="rule-bands"><li className="rbl-down"><b>줄었음</b> {signed(LOW)} 이하</li><li className="rbl-same"><b>비슷</b> 그 사이</li><li className="rbl-up"><b>늘었음</b> {signed(HIGH)} 이상</li></ul>
    <ul className="rule-read">{dots.map(([name, m], i) => <li key={name} style={delay(1200 + i * 900)}>
      <b>{place.name} {dayName(night.date)} 밤 {name}</b> {m.ratio === null ? verdictText(m, name, labels) : `${signed(m.ratio)} → ${BAND_NAME[band(m.status)]}`}</li>)}</ul>
    <p className="scn-note">평소 = 앞선 같은 요일 밤. 밤 10시~새벽 1시 30분 값 7번 중 {HOLD_MIN}번보다 적게 오면 판단 보류. 사람 수는 서울시 추정 인구, 결제는 한 카드사 건수(매출액이 아님).</p>
  </div>
}

function Spark({ code, date }: { code: string; date: string }) {
  const night = places.find(p => p.code === code)!.nights.find(n => n.date === date)!
  const v = night.slots.map(s => typeof s.payment === 'number' ? s.payment : null)
  const max = Math.max(1, ...v.filter((n): n is number => n !== null))
  const pts = v.map((n, i) => n === null ? null : `${(i / (v.length - 1)) * 200},${56 - (n / max) * 48}`)
  return <svg viewBox="0 0 200 60" className="spark" role="img" aria-label="그 밤 30분마다 본 카드 결제 건수 흐름">
    <polyline points={pts.filter(Boolean).join(' ')} className="spark-line"/>
    {pts.map((p, i) => p && <circle key={i} cx={p.split(',')[0]} cy={p.split(',')[1]} r="3" className="spark-pt"/>)}
  </svg>
}

function Three({ pick }: { pick: Pick }) {
  const place = places.find(p => p.code === pick.code)!
  const night = place.nights.find(n => n.date === pick.date)!
  const pop = verdictText(night.metrics.population, '사람', labels), pay = verdictText(night.metrics.payment, '결제', labels)
  const did = pick.kind + (pick.time ? ` ${pick.time}까지` : '')
  const pct = (m: Metric) => m.ratio === null ? '비교 못 함' : signed(m.ratio)
  const cur = { place: place.name, date: night.date, kind: pick.kind, time: pick.time }
  const same = (r: typeof cur) => r.place === cur.place && r.date === cur.date && r.kind === cur.kind && r.time === cur.time
  const rows = (pick.rows.some(same) ? [...pick.rows] : [...pick.rows, cur]).slice(-3)
  return <div className="scn-three">
    <p className="three-rec">{dayName(night.date)} 밤 · {place.name} · 해 본 일 {did} · {pop} · {pay}</p>
    <ul className="three-cards">
      <li className="three-c t-shop" style={delay(500)}><p className="aud-who">상인회</p><p className="aud-aim">장사를 더 잘하게</p>
        <p className="tc-big">해 본 일 {did}</p><p>그 밤 {pop} · {pay}</p><p className="tc-note">다음 날 아침 무료 성적표(지금은 손으로 갱신, 자동 발행은 계획)</p></li>
      <li className="three-c t-city" style={delay(1100)}><p className="aud-who">서울시·자치구</p><p className="aud-aim">공공의 목적</p>
        <p className="tc-quote">{dayName(night.date)} 밤 {place.name}: 상인회가 해 본 일(예시)은 {did}. 사람 {pct(night.metrics.population)}, 결제 {pct(night.metrics.payment)}(평소 같은 요일 밤과 비교).</p><p className="tc-note">성과 보고에 붙일 한 줄 · 다음 행사를 고를 근거</p></li>
      <li className="three-c t-biz" style={delay(1700)}><p className="aud-who">기업·금융</p><p className="aud-aim">결제 흐름부터</p><Spark code={place.code} date={night.date}/>
        <p className="tc-note">30분마다 본 카드 결제 건수(밤 10시~새벽 1시, 갱신 안 된 값은 뺌)</p>
        <p className="led"><b>쌓인 기록 {rows.length}줄</b>{rows.map((r, i) => <span key={i}>{r.place} · {dayName(r.date)} · {r.kind}</span>)}</p>
        <p className="aud-tags"><span className="aud-tag">공간 기업 <TagChip tag="제안"/></span><span className="aud-tag">금융 <TagChip tag="제안"/></span></p></li>
    </ul>
    <div className="three-end" style={delay(2600)}>
      <svg viewBox="0 0 220 200" className="mini-circles" aria-hidden="true">
        <circle cx="110" cy="70" r="58" className="mc-city"/><circle cx="68" cy="140" r="58" className="mc-shop"/><circle cx="152" cy="140" r="58" className="mc-biz"/>
        <circle cx="110" cy="117" r="26" className="mc-core"/>
      </svg>
      <p><b>골목 성적표</b>가 가운데에서 셋을 이으려 합니다. 살(무료 성적표)을 주고 뼈(쌓이는 현장 기록)를 취합니다 <TagChip tag="계획"/></p>
    </div>
  </div>
}

export function Scenes({ pick, warn, play = false, start = 0 }: { pick: Pick; warn: ReactNode; play?: boolean; start?: number }) {
  const [i, setI] = useState(start)
  const [auto, setAuto] = useState(play)
  useEffect(() => setI(start), [start])
  const go = (n: number) => setI(Math.max(0, Math.min(SCENES.length - 1, n)))
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; if (t && (t.isContentEditable || ['INPUT','SELECT','TEXTAREA'].includes(t.tagName))) return; if (e.key === 'ArrowRight') setI(n => Math.min(SCENES.length - 1, n + 1)); if (e.key === 'ArrowLeft') setI(n => Math.max(0, n - 1)) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!auto || i >= SCENES.length - 1) return
    const t = window.setTimeout(() => setI(n => n + 1), SCENE_MS)
    return () => window.clearTimeout(t)
  }, [auto, i])
  const s = SCENES[i]
  const body = [<Why/>, <How pick={pick}/>, <Stack pick={pick}/>, <Rule pick={pick}/>, <Three pick={pick}/>][i]
  return <section className="panel scn" aria-roledescription="장면" aria-label={`${i + 1} / ${SCENES.length} ${s.title}`} data-scene={s.key}>
    <div className="scn-head"><span className="scn-n">{i + 1} / {SCENES.length}</span><h2 className="scn-title">{s.title}</h2></div>
    {s.key !== 'why' && s.key !== 'rule' && warn}
    <div className="scn-body" key={s.key + pick.code + pick.date + pick.line}>{body}</div>
    <nav className="scn-nav" aria-label="장면 넘기기">
      <button type="button" className="btn" onClick={() => go(i - 1)} disabled={i === 0}>← 이전</button>
      <span className="scn-dots">{SCENES.map((x, n) => <button key={x.key} type="button" className={'scn-dot' + (n === i ? ' on' : '')} aria-label={`${n + 1}번 장면`} aria-current={n === i} onClick={() => go(n)}/>)}</span>
      <button type="button" className="btn" onClick={() => setAuto(a => !a)}>{auto ? '자동 넘김 멈춤' : '자동 넘김'}</button>
      <button type="button" className="btn btn-main" onClick={() => go(i + 1)} disabled={i === SCENES.length - 1}>다음 →</button>
    </nav>
  </section>
}
