import { useEffect, useState } from 'react'
import data from './data/scorecard.json'
import { requestHub, type RecordRow, type RecordsData } from './intake'
import { STRUCTURE_LEAD, STRUCTURE_SOURCE } from './structure'

const { places } = data
const dates = places.flatMap(p => p.nights.map(n => n.date))
const latest = dates.reduce((a,b) => a > b ? a : b)
export const months = [...new Set(dates.map(d => d.slice(0,7)))].sort().reverse()
const fallback = places.find(p => p.code === 'POI009' && p.nights.some(n => n.date === latest)) ?? places.find(p => p.nights.some(n => n.date === latest))!
type Work = Pick<RecordRow,'place'|'date'|'kind'|'timeLabel'>
type Records = Work[] | '갱신 실패' | '기록 확인 중'
const method = '평소는 앞선 같은 요일 밤 최대 3번의 가운데 값이에요.'
const note = '초안이에요. 원인을 뜻하지 않아요. 사람은 서울시 추정 인구, 결제는 한 카드사 건수예요.'
const headings = ['사업계획서 목표와 기록', '이달에 확인한 내용']

export function monthlyReport(place: typeof places[number], month: string, records: Records) {
  const nights = place.nights.filter(n => n.date.startsWith(month+'-'))
  const counts = {오름:0, 비슷:0, 내림:0, 보류:0, 부족:0}
  const increased: string[] = []
  let payments = 0
  for (const {date, metrics:{population, payment}} of nights) {
    const s = population.status
    if (s === '오름' || s === '비슷' || s === '내림') counts[s]++
    else if (s === '비교할 밤 부족') counts.부족++
    else counts.보류++ // 비교할 값이 부족한 밤도 판정을 보류한다.
    if (s === '오름' && population.ratio != null) increased.push(date+' · 평소의 '+population.ratio+'배')
    if (['오름','비슷','내림'].includes(payment.status)) payments++
  }
  const slots = nights.map(n => n.slots).flat()
  const missing = (key:'population'|'payment') => slots.filter(s => typeof s[key] !== 'number').length
  const work = typeof records === 'string' ? records : records
    .filter(r => r.place === place.name && r.date?.startsWith(month+'-'))
    .map(r => [r.date,r.kind || '내용 미확인',r.timeLabel].filter(Boolean).join(' · ')).join('\n') || '해당 기록 없음'
  const rows = [
    ['사람이 늘었다 (서울시 추정 인구, 방문 고객수 아님)', counts.오름+'밤'],
    ['비슷', counts.비슷+'밤'],
    ['줄었다', counts.내림+'밤'],
    ['판단 보류 (비교할 값 부족 포함)', counts.보류+'밤'],
    ['비교할 밤 부족', counts.부족+'밤'],
    ['사람이 늘어난 밤', increased.join('\n') || '해당 밤 없음'],
    ['시장 전체 매출액 증가율 참고 · 결제 판정', payments+'밤'],
    ['자료 빠진 칸 (지표별 '+slots.length+'칸 중)', '사람 '+missing('population')+'칸 · 결제 '+missing('payment')+'칸'],
    ['해 본 일 (전체 장소의 최근 기록 최대 20건 중)', work],
  ]
  const title = place.name+' · '+month+' 월별 실적 보고서 초안'
  const scope = (nights.length ? '자료가 있는 '+nights.length+'밤을 셌어요.' : '이달 밤 자료가 없어요.')+' 방문객 수와 매출액 증가율은 알 수 없어요.'
  const table = [headings,['---','---'],...rows].map(row =>
    '| '+row.map(cell => cell.replaceAll('|','\\|').replaceAll('\n','<br>')).join(' | ')+' |').join('\n')
  const markdown = ['# '+title, STRUCTURE_LEAD, scope, method, table, STRUCTURE_SOURCE, note].join('\n\n')
  return {title,scope,rows,markdown}
}

export function Report({params}:{params:URLSearchParams}) {
  const place = places.find(p => p.code === params.get('place')) ?? fallback
  const requested = params.get('month') ?? ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : months[0]
  const [records,setRecords] = useState<Records>('기록 확인 중')
  const [message,setMessage] = useState('')
  useEffect(() => {
    requestHub().then(({recent}:RecordsData) => setRecords(Array.isArray(recent) ? recent : '갱신 실패'))
      .catch(() => setRecords('갱신 실패'))
  },[])
  const {title,scope,rows,markdown} = monthlyReport(place,month,records)
  function choose(code:string, month:string) {
    window.location.hash = '/report?'+new URLSearchParams({place:code,month})
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown)
      setMessage('복사했어요.')
    } catch { setMessage('복사하지 못했어요. 보고서 내용을 직접 선택해 주세요.') }
  }
  const loading = records === '기록 확인 중'
  return <article className="panel stack monthly-report">
    <div className="report-controls">
      <label>장소 <select value={place.code} onChange={e => choose(e.target.value,month)}>
        {places.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
      </select></label>
      <label>보고 월 <select value={month} onChange={e => choose(place.code,e.target.value)}>
        {[...new Set([month,...months])].sort().reverse().map(m => <option key={m}>{m}</option>)}
      </select></label>
      <button disabled={loading} onClick={copy}>복사</button>
      <button disabled={loading} onClick={() => window.print()}>인쇄</button>
      <span role="status">{message}</span>
    </div>
    <h1>{title}</h1><p>{STRUCTURE_LEAD}</p><p>{scope}</p><p>{method}</p>
    <table><thead><tr>{headings.map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(([label,value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
    </table>
    <small>{STRUCTURE_SOURCE}</small><p>{note}</p>
  </article>
}
