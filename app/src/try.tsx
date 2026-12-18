/**
 * S-006 시범 미리보기(12/18 밤 팀: 상인회 정보를 수집 → 수치화 → 서울시·기업과의 관계를 시뮬레이션으로).
 * 입력은 시연용 예시이고 어디에도 저장하지 않는다(localStorage·fetch 없음, 쌓기는 화면 안 메모리만).
 * 정리는 정해진 규칙(낱말·정규식)으로만 한다. 숫자는 scorecard.json의 그 골목·그 밤 값만 쓴다. 원인(덕분·때문)은 말하지 않는다.
 */
import { useState, type ReactNode } from 'react'
import data from './data/scorecard.json'
import { verdictText } from './verdict'
import { TagChip } from './story'
import { Scenes } from './scenes'

export const TRY_TITLE = '시범 미리보기 · 상인회 한 줄이 성적표가 되기까지'
export const TRY_WARN = '시연용 예시 입력입니다. 실제 상인회 기록이 아니고, 아무 데도 저장하지 않습니다.'
export const PRESETS = ['오늘 밤 11시까지 열었어요', '골목 입구에 안내판을 세웠어요', '가게 앞 공연을 했어요']
export const SAME_LINE = '해 본 일과 그 밤 숫자를 같은 줄에 둡니다. 원인(덕분인지)은 말하지 않습니다.'
export const LEDGER_NOTE = '쌓일수록 ‘어떤 해 본 일 뒤 어떤 밤이었나’를 골목마다 비교할 수 있게 됩니다'

export type Kind = '영업 연장' | '안내' | '행사' | '기타'
/** 정해진 규칙으로 한 줄을 칸으로 나눈다(AI 없음). 시각은 영업 연장일 때 밤 시각(11시 → 23:00)으로 읽는다 */
export function parseLine(line: string): { kind: Kind; time: string | null } {
  const kind: Kind = /열었|연장|늦게까지|영업/.test(line) ? '영업 연장'
    : /안내|표지|현수막|지도/.test(line) ? '안내'
    : /공연|행사|버스킹|축제|이벤트/.test(line) ? '행사' : '기타'
  const m = line.match(/(\d{1,2})\s*시/)
  if (!m) return { kind, time: null }
  let h = Number(m[1])
  if (kind === '영업 연장' && h >= 1 && h <= 12) h += 12
  return { kind, time: String(h).padStart(2, '0') + ':00' }
}

const places = data.places
const labels: Record<string, string> = data.meta.labels
const dayName = (date: string) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' }).format(new Date(date))
type Metric = { status: string; count: number; ratio: number | null; nights: number }
/** 평소 같은 요일 밤과 비교한 값(화면 다른 곳과 같은 판정 글 + 몇 % 많고 적은지) */
function metricText(m: Metric, name: string, pct: (v: number, past?: boolean) => string) {
  const v = verdictText(m, name, labels)
  return m.ratio === null ? v : v + ' · 평소 같은 요일 밤보다 ' + pct(m.ratio, true)
}
type Row = { place: string; date: string; line: string; kind: Kind; time: string | null; people: string; pay: string }

export function Try({ pct, play = false, scene = 0 }: { pct: (v: number, past?: boolean) => string; play?: boolean; scene?: number }) {
  const start = places.find(p => p.name === '잠실역') ?? places[0]
  const [code, setCode] = useState(start.code)
  const place = places.find(p => p.code === code) ?? start
  const nights = place.nights.slice(0, 7)
  const [date, setDate] = useState(nights[0].date)
  const night = place.nights.find(n => n.date === date) ?? nights[0]
  const [line, setLine] = useState(PRESETS[0])
  const [step, setStep] = useState(1)
  const [rows, setRows] = useState<Row[]>([])
  const parsed = parseLine(line)
  const pop = night.metrics.population as Metric, pay = night.metrics.payment as Metric
  const people = metricText(pop, '사람', pct), payText = metricText(pay, '결제', pct)
  const did = parsed.kind + (parsed.time ? ` (${parsed.time}까지)` : '')
  const row: Row = { place: place.name, date: night.date, line, kind: parsed.kind, time: parsed.time, people, pay: payText }
  const warn = <p className="try-warn" role="note">{TRY_WARN}</p>
  const card = (n: number, title: string, body: ReactNode) =>
    <section className={'panel stack try-step' + (step >= n ? ' try-on' : '')} aria-labelledby={'try-' + n}>
      <h2 id={'try-' + n}><span className="try-n">{n}</span> {title}</h2>{warn}{step >= n ? body : <p className="note">앞 단계를 마치면 열려요.</p>}</section>
  return <>
    <section className="panel stack"><h1>{TRY_TITLE}</h1>{warn}
      <p>상인회가 카톡으로 남긴 한 줄을 칸으로 정리하고, 그 골목 그 밤의 실제 숫자 옆에 두면 상인회·서울시·기업이 같은 기록을 각자 쓸 수 있어요. 다섯 장면으로 먼저 보고, 아래 네 단계를 직접 눌러 보세요.</p></section>
    <Scenes pick={{ code: place.code, date: night.date, line, kind: parsed.kind, time: parsed.time, rows }} warn={warn} play={play} start={scene}/>
    {card(1, '수집 · 상인회 한 줄', <>
      <div className="try-pick">
        <label>골목 <select value={code} onChange={e => { const p = places.find(x => x.code === e.target.value)!; setCode(p.code); setDate(p.nights[0].date) }}>
          {places.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
        <label>밤 <select value={night.date} onChange={e => setDate(e.target.value)}>
          {nights.map(n => <option key={n.date} value={n.date}>{dayName(n.date)} 밤</option>)}</select></label>
      </div>
      <p className="try-presets">{PRESETS.map(t => <button key={t} type="button" className={'btn' + (t === line ? ' btn-main' : '')} onClick={() => setLine(t)}>{t}</button>)}</p>
      <label className="try-free">직접 쓰기 <input value={line} onChange={e => setLine(e.target.value)} maxLength={60}/></label>
      <div className="bubble-row"><span className="bubble-who">{place.name} 상인회</span><p className="bubble">{line}</p></div>
      {step === 1 && <button type="button" className="btn btn-main" onClick={() => setStep(2)}>칸으로 정리하기 →</button>}
    </>)}
    {card(2, '정리 · 칸으로 나누기', <>
      <table><caption>정한 규칙으로 나눈 칸</caption><tbody>
        <tr><th>날짜</th><td>{dayName(night.date)} 밤</td></tr>
        <tr><th>골목</th><td>{place.name}</td></tr>
        <tr><th>해 본 일</th><td>{parsed.kind}</td></tr>
        <tr><th>시각</th><td>{parsed.time ?? '말에 없음'}</td></tr></tbody></table>
      <p className="try-tagline">시범에서는 AI가 이 정리를 돕고 사람이 확인 <TagChip tag="계획"/></p>
      {step === 2 && <button type="button" className="btn btn-main" onClick={() => setStep(3)}>그 밤 숫자 붙이기 →</button>}
    </>)}
    {card(3, '수치화 · 그 밤 숫자 옆에', <>
      <ul className="try-nums"><li>{people}</li><li>{payText}</li></ul>
      <p className="note">밤 10시~새벽 1시, 30분마다 본 값을 평소 같은 요일 밤과 비교했어요. 사람 수는 서울시 추정 인구, 결제는 한 카드사 건수예요(매출액이 아님).</p>
      <p><b>{SAME_LINE}</b></p>
      {step === 3 && <button type="button" className="btn btn-main" onClick={() => setStep(4)}>세 곳에 보내기 →</button>}
    </>)}
    {card(4, '관계 · 같은 기록, 세 곳의 쓸모', <>
      <ul className="aud-cards">
        <li className="aud aud-shop"><p className="aud-who">상인회</p><p className="aud-aim">장사를 더 잘하게</p>
          <p className="aud-say">해 본 일: {did} · 그 밤 {people} · {payText}</p></li>
        <li className="aud aud-city"><p className="aud-who">서울시·자치구</p><p className="aud-aim">공공의 목적</p>
          <p className="aud-say">{dayName(night.date)} 밤 {place.name}: 상인회가 해 본 일(예시)은 {did}. 그 밤 {people}, {payText}. 비교 기준은 평소 같은 요일 밤이에요.</p></li>
        <li className="aud aud-biz"><p className="aud-who">기업·금융</p><p className="aud-aim">결제 흐름부터</p>
          <p className="aud-say">기록이 한 줄씩 쌓여요. 결제는 건수이고 매출액이 아니에요.</p>
          <p className="aud-tags"><span className="aud-tag">공간 기업에 팔기 <TagChip tag="제안"/></span><span className="aud-tag">금융 자료로 쓰기 <TagChip tag="제안"/></span></p>
          <button type="button" className="btn btn-main" onClick={() => setRows(r => r.some(x => x.place === row.place && x.date === row.date && x.line === row.line) ? r : [...r, row])}>이 기록 쌓기</button></li>
      </ul>
      <div className="try-ledger"><table><caption>쌓인 기록(이 화면 안에서만, 새로 고치면 지워짐) · {rows.length}줄</caption>
        <thead><tr><th>골목</th><th>날짜</th><th>해 본 일</th><th>사람</th><th>결제</th></tr></thead>
        <tbody>{rows.length ? rows.map((r, i) => <tr key={i}><td>{r.place}</td><td>{dayName(r.date)}</td><td>{r.kind}{r.time ? ' ' + r.time : ''}</td><td>{r.people}</td><td>{r.pay}</td></tr>)
          : <tr><td colSpan={5}>아직 쌓은 줄이 없어요. 위에서 골목·밤·한 줄을 바꿔 가며 쌓아 보세요.</td></tr>}</tbody></table></div>
      <p className="try-tagline">{LEDGER_NOTE} <TagChip tag="계획"/></p>
      <button type="button" className="btn" onClick={() => { setStep(1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>다른 한 줄로 다시 해 보기</button>
    </>)}
  </>
}
