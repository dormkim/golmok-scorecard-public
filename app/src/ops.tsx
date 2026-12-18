import data from './data/scorecard.json'
import type { RecordsData } from './intake'
import { SITE } from './aeo'
import { url } from './delivery'

/** 운영 현황: 받은 기록 묶음(서버 stats)과, 서울시 자료로 매긴 골목별 최근 성적(늘었음이 많은 순). 원인을 뜻하지 않는다. */
export function placeLeaders(nights = 14) {
  return data.places.map(p => {
    const recent = p.nights.slice(0, nights).map(n => n.metrics.population)
    const judged = recent.filter(m => ['오름', '비슷', '내림'].includes(m.status as string))
    const up = judged.filter(m => m.status === '오름').length
    const ratios = judged.map(m => m.ratio).filter((r): r is number => typeof r === 'number')
    const sorted = [...ratios].sort((a, b) => a - b), h = Math.floor(sorted.length / 2)
    const mid = sorted.length ? Math.round((sorted.length % 2 ? sorted[h] : (sorted[h - 1] + sorted[h]) / 2) * 100) / 100 : null
    return { name: p.name, code: p.code, up, judged: judged.length, mid }
  }).filter(p => p.up > 0).sort((a, b) => b.up / b.judged - a.up / a.judged || b.judged - a.judged || a.name.localeCompare(b.name, 'ko'))
}

/** 아침 발행 기록: 밤마다 다음 날 아침에 나갈 성적표 한 통. 지금은 발행본만 쌓고, 카톡 자동 발송은 알림톡 승인 뒤. */
export function morningLog(count = 7) {
  const dates = [...new Set(data.places.flatMap(p => p.nights.map(n => n.date)))].sort().reverse().slice(0, count)
  return dates.map(date => {
    const judged = data.places.flatMap(p => p.nights.filter(n => n.date === date && ['오름', '비슷', '내림'].includes(n.metrics.population.status as string)).map(n => ({ name: p.name, status: n.metrics.population.status })))
    const up = judged.filter(j => j.status === '오름').map(j => j.name)
    const [, m, d] = date.split('-').map(Number)
    const text = judged.length
      ? `[골목 성적표] ${m}/${d} 밤: ` + (up.length ? `판정한 ${judged.length}곳 중 ${up.length}곳에서 사람이 앞선 같은 요일 밤보다 늘었어요(${up.slice(0, 3).join('·')}${up.length > 3 ? ' 외' : ''}).` : `판정한 ${judged.length}곳 모두 앞선 같은 요일 밤과 비슷하거나 줄었어요.`) + ` 자세히 ${SITE}/${url('/', date)}`
      : `[골목 성적표] ${m}/${d} 밤: 비교할 자료가 모자라 판단을 보류했어요.`
    return { date, judged: judged.length, up: up.length, text }
  })
}

function Bars({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(r => r[1]))
  return <div className="ops-bars"><h3>{title}</h3>
    {rows.length ? <ul>{rows.map(([k, n]) => <li key={k}><span>{k}</span><i style={{ width: `${Math.round(n / max * 100)}%` }}/><b>{n}</b></li>)}</ul> : <p className="note">아직 없음</p>}
  </div>
}

export function OpsBoard({ records, failed }: { records?: RecordsData; failed?: boolean }) {
  const s = records?.stats
  const leaders = placeLeaders()
  return <section className="panel stack ops-board" id="ops">
    <h2>운영 현황</h2>
    <p className="note">운영자 화면이에요. 받은 기록은 지금은 시험 입력이고, 골목 성적은 서울시 자료로 매긴 판정이에요(원인을 뜻하지 않음).</p>
    {failed ? <p className="note">갱신 실패 — 받은 기록 묶음을 읽지 못했어요.</p> : !s ? <p className="note">받은 기록 확인 중</p> : <>
      <p><b>받은 기록 {records!.total}건</b> · 오늘 {records!.today}건 · 보낸 사람 {s.senders}명(열쇠로만 셈)</p>
      <div className="ops-grid">
        <Bars title="날마다 받은 건수(최근 7일)" rows={s.byDay}/>
        <Bars title="많이 보낸 골목" rows={s.byPlace}/>
        <Bars title="해 본 일" rows={s.byKind}/>
        <Bars title="답장이 어떻게 나갔나(처리 상태)" rows={s.byStatus}/>
        <Bars title="되물은 말" rows={s.byAsk}/>
      </div>
    </>}
    <h3>아침 발행 기록(최근 7밤)</h3>
    <p className="note">밤마다 다음 날 아침에 상인회로 나갈 한 통이에요. 지금은 이 발행본만 쌓이고, 카톡 자동 발송은 알림톡 승인 뒤예요(계획). 지금 상인회는 카톡 “어젯밤 성적표” 버튼과 이 사이트로 봐요.</p>
    <ol className="morning-log">{morningLog().map(m => <li key={m.date}><b>{m.date} 밤 → 다음 날 아침</b><p>{m.text}</p></li>)}</ol>
    <h3>최근 14밤 중 사람이 늘어난 밤이 있었던 골목(많은 순, 동점은 이름순)</h3>
    <p className="note">판정하지 못한 밤은 셈에서 빼요. 비교 기준은 앞선 같은 요일 밤이에요.</p>
    <table><thead><tr><th>골목</th><th>늘었음 / 판정한 밤</th><th>앞선 같은 요일 대비(판정한 밤의 가운데 값)</th></tr></thead>
      <tbody>{leaders.map(p => <tr key={p.code}><th scope="row"><a href={'#/place/' + p.code}>{p.name}</a></th><td>{p.up} / {p.judged}</td><td>{p.mid == null ? '—' : p.mid + '배'}</td></tr>)}</tbody></table>
  </section>
}
