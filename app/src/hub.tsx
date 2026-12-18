import { useEffect, useState } from 'react'
import registry from './data/registry.json'
import { Promotion, TonightNews } from './News'
import data from './data/scorecard.json'
import { myKey, requestMine, type MineData, buildRows, MESSAGES, replyText, dayName, evaluateCases, processText, seoulStamp, type HubRow, type Role, type RecordRow, requestHub, type RecordsData, type Receipt } from './intake'
import cases from './data/intake_cases.json'
export * from './intake'
import { TagChip } from './story'
import { OpsBoard } from './ops'
import kakaoQr from './kakao-qr.svg?raw'
export const KAKAO_CHAT = 'https://pf.kakao.com/_xjcBDX/chat'

export const HUB_BANNER = '아래 다시 보기 장면의 메시지는 예시예요. 직접 보내 보기와 카톡 채널 “골목 성적표”는 실제 서버로 가고, 점수는 실제 서울시 자료로 계산합니다.'
export const HUB_TICK = 1500
const PHASES = 4

export const HUB_END = MESSAGES.length * PHASES

/** 보낸 사람 한 명의 기록만. 열쇠는 이 브라우저에서 보낸 뒤 받거나, 카톡 “내 기록” 링크(?me=)로 온다. */
export function MyRecords({ me, refreshKey }: { me?: string | null; refreshKey?: unknown }) {
  const [who, setWho] = useState<string | null>(null)
  const [data, setData] = useState<MineData | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { setWho(myKey(me)) }, [me, refreshKey])
  useEffect(() => {
    if (!who) return
    setFailed(false)
    requestMine(who).then(setData).catch(() => setFailed(true))
  }, [who, refreshKey])
  return <section className="panel stack" aria-labelledby="hub-mine">
    <h2 id="hub-mine">내가 보낸 기록</h2>
    {!who && <p className="note">이 브라우저에서 한 줄 보내거나, 카톡 채널에서 “내 기록” 버튼을 누르면 받은 링크로 내 기록만 볼 수 있어요. 계정 없이 되돌릴 수 없는 열쇠로만 구분해요.</p>}
    {who && failed && <p role="alert">갱신 실패 · 내 기록을 불러오지 못했어요.</p>}
    {who && data && <>
      <p>보낸 기록 {data.total}건 · 운영실의 다른 표는 모든 기록을 모아 보는 운영자 화면이에요.</p>
      {!!data.recent.length && <table className="hub-db"><caption>내 기록 · 최근 20건</caption>
        <tbody>{data.recent.map((row, i) => <tr key={i}>
          <td data-label="골목">{row.place ?? '미상'}</td><td data-label="밤">{row.date} {row.timeLabel}</td>
          <td data-label="해 본 일">{row.kind} {row.shops}</td><td data-label="상태">{row.status}</td>
        </tr>)}</tbody></table>}
    </>}
  </section>
}

/** 12/19 팀: 쌓인 기록이 누구에게 무엇으로 가나. 같은 기록(가상 예시 + 실제 저장)에서 센다. */
export function Destinations({ records }: { records?: RecordsData }) {
  const all = buildRows(MESSAGES)
  const places = new Set(all.map(r => r.place).filter(Boolean)).size
  const held = all.filter(r => r.status === '보류').length
  const real = records?.total
  return <section className="panel stack" aria-labelledby="hub-dest">
    <h2 id="hub-dest">쌓인 기록이 가는 곳</h2>
    <p>가상 예시 {all.length}건이 골목 {places}곳에 걸쳐 {all.length}줄로 정리됐고(보류 {held}건){real != null ? `, 실제로 저장된 기록은 ${real}건이에요` : ''}. 서울시 자료는 네 곳 모두에, 쌓인 기록은 지금 보고서와 자료 받기로 가요.</p>
    <div className="dest-grid">
      <a className="dest" href="#/tonight"><b>시민·방문객</b><span className="chip chip-now">구현</span><span>오늘 밤 어디가 평소보다 붐비는지(서울시 자료). 상인회 소식을 시민 화면에 올리는 건 계획</span></a>
      <a className="dest" href="#/report"><b>상인회</b><span className="chip chip-now">구현</span><span>월별 실적 보고서 초안(쌓인 기록의 “해 본 일”이 한 칸에 들어감). 홍보 글은 운영실에서 보낸 뒤 바로 나와요</span></a>
      <a className="dest" href="#/use"><b>기업·AI</b><span className="chip chip-now">구현</span><span>공개 주소로 받는 밤 기록·평소 기준·서울시 예측 대비 실제·쌓인 기록. 기업과 해 볼 시험은 계획</span></a>
      <a className="dest" href="#/data"><b>서울시·자치구</b><span className="chip chip-plan">제안</span><span>골목별 같은 기준 성적과 서울시 자료의 빈칸. 시범사업으로 함께 풀 제안</span></a>
    </div>
    <p className="note">예시 메시지와 상인회는 가상이에요. 사람 수는 서울시 추정 인구, 결제는 한 카드사 건수이고, 원인을 뜻하지 않아요.</p>
  </section>
}

export function phaseAt(step: number, index: number) {
  const begin = index * PHASES + 1
  if (step < begin) return -1
  return Math.min(PHASES - 1, step - begin)
}

export function clampStep(raw: string | null | undefined) {
  if (raw == null || raw === '') return 0
  if (raw === 'end') return HUB_END
  if (raw === 'mid') return Math.floor(HUB_END / 2)
  const n = Number(raw)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(HUB_END, Math.floor(n)))
}

export function initialCursor(opts: { reduced: boolean; step: string | null; play: boolean }) {
  if (opts.step != null && opts.step !== '') return clampStep(opts.step)
  if (opts.reduced) return HUB_END
  return opts.play ? 0 : 0
}

function reducedNow() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const PHASE_NAME = ['받음', '칸 나누기', '확인 상태', '점수 붙임']

function Slots({ row, sources }: { row: HubRow | RecordRow; sources?: Receipt['sources'] }) {
  const fields = ['date','place','kind','timeLabel','shops','evidence','role','received']
  const time = row.timeLabel ? row.timeLabel + ('conflict' in row && row.conflict ? ' · 말이 다름' : '') : '빈칸'
  const cells: [string, string][] = [
    ['날짜', row.date ? dayName(row.date) : '빈칸'],
    ['골목', row.place ?? '빈칸'],
    ['해 본 일 종류', row.kind ?? '빈칸'],
    ['시각', time],
    ['참여 가게 수', row.shops ?? '빈칸'],
    ['증빙', row.evidence],
    ['보낸 사람 역할', row.role],
    ['받은 시각', `${row.received} · ${'channel' in row ? row.channel : '직접 입력'}`],
  ]
  return <dl className="hub-slots">{cells.map(([k, v],i) => <div key={k}><dt>{k}</dt><dd>{v}{sources && <div className="note">{sources[fields[i]]}</div>}</dd></div>)}</dl>
}

function ratioCell(ratio: number | null) {
  return ratio === null ? '배수 없음' : ratio + '배'
}

function replyFor(rows: HubRow[], row: HubRow) {
  if (!row.conflict) return replyText(row)
  const mates = rows.filter(r => r.conflict && r.placeCode === row.placeCode && r.date === row.date)
  return replyText(row, mates)
}

const trials = evaluateCases(cases)
const labels: Record<string, string> = { date: '날짜', place: '골목', timeLabel: '시각', shops: '참여 가게 수', kind: '종류', status: '상태' }

export function Hub({ play = true, step = null, me = null }: { play?: boolean; step?: string | null; me?: string | null }) {
  const pinned = step != null && step !== ''
  const [cursor, setCursor] = useState(() => initialCursor({ reduced: reducedNow(), step, play }))
  const [playing, setPlaying] = useState(() => play && !pinned && !reducedNow())
  const [draft, setDraft] = useState('')
  const [role, setRole] = useState<Role>('사장님')
  const [receipt, setReceipt] = useState<Receipt>()
  const [busy, setBusy] = useState(false)
  const [records, setRecords] = useState<RecordsData>()
  const [failed, setFailed] = useState(false)
  function update(data: RecordsData) {
    setRecords(old => old && old.total > data.total ? old : data)
    setFailed(false)
  }
  function refresh() {
    requestHub().then(update).catch(() => setFailed(true))
  }
  useEffect(refresh, [])
  useEffect(() => {
    if (step != null && step !== '') {
      setPlaying(false)
      setCursor(clampStep(step))
      return
    }
    if (reducedNow()) {
      setPlaying(false)
      setCursor(HUB_END)
      return
    }
    setPlaying(play)
    if (play) setCursor(0)
  }, [play, step])
  useEffect(() => {
    if (!playing || cursor >= HUB_END) return
    const id = window.setTimeout(() => setCursor(c => Math.min(HUB_END, c + 1)), HUB_TICK)
    return () => window.clearTimeout(id)
  }, [playing, cursor])
  const arrived = MESSAGES.filter((_, i) => phaseAt(cursor, i) >= 0).length
  const rows = buildRows(MESSAGES.slice(0, arrived))
  const ready = (i: number) => i >= arrived || phaseAt(cursor, i) >= 3
  const shownDb = rows.filter((_, i) => ready(i))
  const gwang = data.places.find(p => p.name === '광화문·덕수궁')
  const jamsil = data.places.find(p => p.name === '잠실역')
  function replay() {
    const end = reducedNow()
    setCursor(end ? HUB_END : 0)
    setPlaying(!end)
  }
  function oneStep() {
    setPlaying(false)
    setCursor(c => Math.min(HUB_END, c + 1))
  }
  async function send() {
    const text = draft.trim()
    if (!text || busy) return
    setBusy(true)
    try {
      const result: Receipt = await requestHub({ text, role })
      setReceipt(result)
      // GET은 최대 10초 전 값일 수 있어 방금 저장한 합계를 먼저 보여 준다.
      if (result.records) update(result.records)
      refresh()
    } catch (error) {
      const reason = error instanceof Error && /[가-힣]/.test(error.message) ? error.message : '화면에서만 처리했어요.'
      setReceipt({ ...processText(text, seoulStamp(), role), saved: false, reason })
    } finally {
      setBusy(false)
    }
  }
  const seenConflict = new Set<string>()
  return <div className="hub">
    <style>{HUB_CSS}</style>
    <p className="hub-banner" role="note">{HUB_BANNER}</p>
    <section className="panel stack">
      <h1>중개 서버</h1>
      <p>카톡 채널과 이 사이트로 들어온 글(작동), 문자·인스타 DM·이메일(계획)을 한 서버가 받아 칸으로 나누고, 그 밤 서울시 자료로 계산한 점수와 나란히 둡니다.</p>
      <div className="hub-controls">
        <button type="button" className="btn" onClick={replay}>다시 보기</button>
        <button type="button" className="btn" onClick={oneStep}>한 단계씩</button>
        <p className="note">{playing ? '자동 재생' : '멈춤'} · {cursor}/{HUB_END} · 전체 {HUB_END * HUB_TICK / 1000}초</p>
      </div>
    </section>
    <section className="panel stack" aria-labelledby="hub-free">
      <h2 id="hub-free">직접 보내 보기</h2>
      <div className="hub-kakao">
        <img src={`data:image/svg+xml;utf8,${encodeURIComponent(kakaoQr)}`} width={120} height={120} alt="카카오톡 채널 골목 성적표 대화 QR" />
        <p><b>카톡으로 보내 보기</b> QR을 찍거나 <a href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer">카카오톡 채널 “골목 성적표”</a>에 한 줄을 보내면 이 칸과 같은 서버가 받아 정리하고 기록에 쌓아요. 답장 아래 “보내는 법”·“어젯밤 성적표” 버튼을 누르면 바로 답이 나와요. 사진은 무엇을 준비했는지만 읽어 답장하고, 사진과 그 내용은 기록에 쌓지 않아요.</p>
      </div>
      <p className="note">정리한 칸은 최근 기록에 공개됩니다. 원문과 전화번호는 저장하지 않습니다. 해석이 어려우면 글을 Gemini에 보냅니다. 개인정보는 적지 마세요.</p>
      <label className="hub-free">보내는 글
        <textarea value={draft} onChange={e => setDraft(e.target.value)} maxLength={500} placeholder="어제 잠실역 앞에서 밤 12시까지 버스킹했어요" />
      </label>
      <label>보낸 사람 역할
        <select value={role} onChange={e => setRole(e.target.value as Role)}>
          <option>사무국</option><option>사장님</option><option>구청</option>
        </select>
      </label>
      <button type="button" className="btn btn-main" onClick={send} disabled={busy || !draft.trim()}>{busy ? '보내는 중…' : '보내기'}</button>
      {receipt && <article className="hub-live" aria-live="polite">
        <strong>{receipt.saved ? '저장됨' : '저장 안 됨 · ' + receipt.reason}</strong>
        <p className="hub-reply">{receipt.reply}</p>
        {receipt.notice && <p role="status">{receipt.notice}</p>}
        <Slots row={receipt.row} sources={receipt.sources} />
        {(() => { const at = data.places.find(p => p.name === receipt.row.place); return at && <a className="btn" href={'#/place/' + at.code + (receipt.row.date ? '?night=' + receipt.row.date.replaceAll('-', '') + '&to=night' : '?to=night')}>{at.name} 그 밤 성적표 보기</a> })()}
        <p>{receipt.row.status} · {receipt.score ? `사람 ${ratioCell(receipt.score.peopleRatio)} · ${receipt.score.peopleStatus} / 결제 ${ratioCell(receipt.score.payRatio)} · ${receipt.score.payStatus}` : '짝지을 성적표 없음'}</p>
      </article>}
    </section>
    {receipt && <Promotion key={receipt.reply} row={receipt.row}/>}
    <MyRecords me={me} refreshKey={receipt}/>
    <section className="panel stack">
      <h2>등록된 골목·가게</h2>
      <p className="note">시연용 예시 등록 정보</p>
      {Array.from(new Set(registry.map(s=>s.place))).map(place=><details key={place}>
        <summary>{place}</summary>
        {registry.filter(s=>s.place===place).map(s=><article className="hub-live" key={s.name}>
          <h3>{s.name} · {s.industry} · 골목 {s.position}</h3>
          <p>{Object.entries(s.menu).map(([name,price])=>name+' '+price.toLocaleString('ko-KR')+'원').join(' · ')}</p>
          <p>평소 마감 · {s.closing.map((time,i)=>'일월화수목금토'[i]+' '+time).join(' · ')}</p>
          <p>외국어 메뉴 {s.foreign?'있음':'없음'} · 카드 결제 {s.card?'가능':'불가'} · {s.consent} 동의</p>
        </article>)}
      </details>)}
    </section>
    <TonightNews records={failed ? undefined : records}/>
    <section className="panel stack">
      <h2>시연 메시지 {MESSAGES.length}건 + 시험 문자 {trials.length}건 + {failed ? '저장 기록은 받지 못함' : records ? `저장된 기록 ${records.total}건` : '저장 기록 확인 중'}</h2>
      {failed && <p role="alert">갱신 실패 · 저장된 기록을 불러오지 못했어요.</p>}
      <button type="button" className="btn" onClick={refresh}>기록 새로고침</button>
      {!!records?.recent.length && <table className="hub-db">
        <caption>최근 저장 기록 · 최대 20건</caption>
        <tbody>{records.recent.map((row, i) => <tr key={i}>
          <td data-label="골목">{row.place ?? '미상'}</td><td data-label="밤">{row.date} {row.timeLabel}</td>
          <td data-label="해 본 일">{row.kind} {row.shops}</td><td data-label="상태">{row.status}</td>
        </tr>)}</tbody>
      </table>}
    </section>
    <OpsBoard records={records} failed={failed}/>
    <Destinations records={failed ? undefined : records}/>
    <section className="panel stack">
      <h2>말투 시험장</h2>
      <p>우리가 만든 시험 문자 {trials.length}건, 실제 상인회 글 아님</p>
      <strong>통과 {trials.filter(t => !t.errors.length).length}/{trials.length}</strong>
      {trials.some(t => t.errors.length) && <h3>규칙만으로 못 맞힌 문자 {trials.filter(t => t.errors.length).length}건 · 이 중 말이 흐린 글은 운영에서 AI가 한 번 더 읽고, 나머지는 규칙을 고칠 거리예요</h3>}
      {trials.filter(t => t.errors.length).map(t => <article key={t.text} className="hub-live">
        <b>{t.text}</b>
        {t.errors.map(e => <p key={e.key}>{labels[e.key]} · 기대 {String(e.expected ?? '빈칸')} / 결과 {e.actual ?? '빈칸'}</p>)}
      </article>)}
      <details><summary>통과한 문자 보기</summary>{trials.filter(t => !t.errors.length).map(t => <p key={t.text}>{t.text}</p>)}</details>
    </section>
    <div className="hub-cols">
      <section className="panel stack" aria-labelledby="hub-in">
        <h2 id="hub-in">받은 메시지함</h2>
        <div aria-live="polite">
          {arrived === 0 && <p className="note">아직 들어온 예시 메시지가 없어요.</p>}
          {rows.slice(0, arrived).map(row => <article key={row.id} className="hub-msg">
            <p className="hub-ch">{row.channel}</p>
            <p className="note">{row.role} · {row.received} · 예시</p>
            <p className={row.channel === '사진' ? 'hub-photo' : row.channel === '카톡' ? 'bubble' : 'hub-text'}>{row.text}</p>
          </article>)}
        </div>
      </section>
      <section className="panel stack" aria-labelledby="hub-proc">
        <h2 id="hub-proc">중개 서버 처리</h2>
        <p>시범에서는 AI가 초안, 사람이 확인해요. 숫자와 판정은 서울시 자료 계산만 씁니다.</p>
        {rows.slice(0, arrived).map((row, i) => <Processed key={row.id} row={row} phase={phaseAt(cursor, i)} />)}
        {arrived === 0 && <p className="note">메시지가 오면 받음, 칸 나누기, 확인 상태, 점수 붙임 순서로 진행해요.</p>}
      </section>
      <section className="panel stack" aria-labelledby="hub-db">
        <h2 id="hub-db">내부 DB</h2>
        <table className="hub-db"><caption>구조화된 줄 {shownDb.length}개</caption>
          <thead><tr><th>장소</th><th>밤</th><th>해 본 일</th><th>사람 배수</th><th>판정</th><th>결제 배수</th><th>판정</th><th>상태</th></tr></thead>
          <tbody>{shownDb.length ? shownDb.map(row => <tr key={row.id}>
            <td data-label="장소">{row.place ?? '빈칸'}</td>
            <td data-label="밤">{row.date ? dayName(row.date) : '빈칸'}</td>
            <td data-label="해 본 일">{row.kind}</td>
            <td data-label="사람 배수">{ratioCell(row.peopleRatio)}</td>
            <td data-label="사람 판정">{row.peopleStatus}</td>
            <td data-label="결제 배수">{ratioCell(row.payRatio)}</td>
            <td data-label="결제 판정">{row.payStatus}</td>
            <td data-label="상태">{row.status}</td>
          </tr>) : <tr><td colSpan={8}>아직 쌓인 줄이 없어요.</td></tr>}</tbody>
        </table>
        <p className="note">사람 수는 서울시 추정 인구예요. 결제는 한 카드사 건수이고 매출액이 아니에요.</p>
      </section>
    </div>
    <section className="panel stack" aria-labelledby="hub-reply-title">
      <h2 id="hub-reply-title">예시 회신</h2>
      {shownDb.length === 0 && <p className="note">점수까지 붙으면 회신 문장이 생겨요.</p>}
      {shownDb.map(row => {
        if (row.conflict) {
          const key = (row.placeCode ?? '') + '|' + row.date
          if (seenConflict.has(key)) return null
          seenConflict.add(key)
        }
        return <p key={row.id} className="hub-reply">{replyFor(rows, row)}</p>
      })}
    </section>
    <section className="panel stack" aria-labelledby="hub-use">
      <h2 id="hub-use">쌓인 자료를 쓰는 곳</h2>
      <div className="hub-uses">
        <article className="hub-use">
          <h3>서울시·자치구</h3>
          <p>지원 판단에 씁니다. 그 밤 성적표의 성과 보고 문장으로 이어져요.</p>
          {gwang && <a className="btn btn-block" href={`#/place/${gwang.code}?night=20261212&to=report`}>성과 보고 한 줄 보기</a>}
        </article>
        <article className="hub-use">
          <h3>기업</h3>
          <p>결제 흐름을 봅니다. <TagChip tag="제안" /></p>
          <p>결제는 한 카드사 건수예요. 금융 자료로 쓰는 것은 우리 <TagChip tag="제안" />이에요.</p>
          {jamsil && <a className="btn btn-block" href={`#/place/${jamsil.code}?night=20261217`}>한 곳의 결제 흐름 보기</a>}
        </article>
        <article className="hub-use">
          <h3>시민</h3>
          <p>오늘 밤 어디 갈까를 고릅니다.</p>
          <a className="btn btn-block" href="#/tonight">오늘 밤 어디 갈까</a>
        </article>
        <article className="hub-use">
          <h3>AI 에이전트</h3>
          <p>쌓인 기록을 글로 읽습니다.</p>
          <p className="hub-links"><a className="btn" href="/llms.txt">llms.txt</a> <a className="btn" href="/today.md">today.md</a></p>
          <p><a href="#/use">공개 API로 자료 받기</a>를 이용해 보세요. MCP는 계획이에요.</p>
        </article>
      </div>
    </section>
  </div>
}

function Processed({ row, phase }: { row: HubRow; phase: number }) {
  return <article className="hub-job">
    <p className="hub-ch">{row.channel}</p>
    <ol className="hub-phases">{PHASE_NAME.map((name, i) => <li key={name} className={phase >= i ? 'is-on' : ''} aria-current={phase === i ? 'step' : undefined}>{name}{phase === i ? ' (지금)' : phase > i ? ' (완료)' : ''}</li>)}</ol>
    {phase >= 1 && <Slots row={row} />}
    {phase >= 2 && <p className={'hub-status is-' + (row.status === '확인됨' ? 'ok' : row.status === '보류' ? 'hold' : 'say')}>{row.status}{row.ask ? ` · 되묻기: ${row.ask}` : ''}{row.conflict ? ' · 둘 다 남기고 보류' : ''}</p>}
    {phase >= 3 && <p>사람 {ratioCell(row.peopleRatio)} · {row.peopleStatus} · 결제 {ratioCell(row.payRatio)} · {row.payStatus}</p>}
  </article>
}

const HUB_CSS = `
.hub { font-size: 16px; }
.hub h1 { font-size: 32px; line-height: 1.3; }
.hub h2 { font-size: 22px; line-height: 1.35; }
.hub h3 { font-size: 18px; line-height: 1.4; margin: 0; }
.hub-banner { position: sticky; top: 0; z-index: 3; margin: 0 0 16px; background: var(--warn-bg); color: var(--warn-ink); border: 1px solid var(--warn-line); border-radius: 8px; padding: 12px 16px; font-size: 16px; font-weight: 700; }
.hub-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.hub-controls .note { margin: 0; }
.hub-free, .hub label { display: block; font-weight: 700; }
.hub textarea, .hub select { display: block; width: 100%; margin-top: 8px; font: inherit; font-size: 16px; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: var(--ink); }
.hub textarea { min-height: 96px; }
.hub-cols { display: grid; gap: 16px; margin-top: 16px; }
.hub-cols > * { min-width: 0; }
@media (min-width: 960px) { .hub-cols { grid-template-columns: minmax(0,0.9fr) minmax(0,1.1fr) minmax(0,1fr); align-items: start; } }
.hub-msg, .hub-job, .hub-live { border-top: 1px solid var(--line); padding-top: 12px; margin-top: 12px; }
.hub-ch { display: inline-block; margin: 0 0 8px; padding: 4px 10px; border-radius: 999px; background: var(--night-soft); color: var(--night); font-weight: 700; font-size: 16px; }
.hub-text, .hub-photo, .hub-reply { font-size: 16px; margin: 8px 0 0; }
.hub-photo { border: 1px dashed var(--night); background: var(--night-soft); border-radius: 8px; padding: 12px; }
.hub-phases { list-style: none; display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; padding: 0; }
.hub-phases li { font-size: 16px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--line); color: var(--muted); }
.hub-phases .is-on { border-color: var(--night); color: var(--night); font-weight: 700; }
.hub-slots { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 8px 0; }
.hub-slots div { min-width: 0; }
.hub-slots dt { font-weight: 700; font-size: 16px; }
.hub-slots dd { margin: 0; font-size: 16px; }
.hub-status { font-size: 16px; font-weight: 700; border-radius: 8px; padding: 8px 12px; }
.hub-status.is-ok { background: var(--night-soft); color: var(--night); }
.hub-status.is-say { background: var(--bg); color: var(--ink); }
.hub-status.is-hold { background: var(--warn-bg); color: var(--warn-ink); }
.hub-db { width: 100%; border-collapse: collapse; }
.hub-db caption { text-align: left; font-size: 16px; font-weight: 700; margin-bottom: 8px; }
.hub-db th, .hub-db td { font-size: 16px; text-align: left; vertical-align: top; }
.hub-db thead { display: none; }
.hub-db tr { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; border: 1px solid var(--line); border-radius: 8px; padding: 12px; margin-top: 12px; }
.hub-db td::before { content: attr(data-label); display: block; font-weight: 700; font-size: 16px; }
.hub-uses { display: grid; gap: 16px; }
@media (min-width: 960px) { .hub-uses { grid-template-columns: 1fr 1fr; } }
@media (min-width: 1200px) { .hub-uses { grid-template-columns: 1fr 1fr 1fr 1fr; } }
.hub-use { border: 1px solid var(--line); border-radius: 8px; padding: 12px; min-width: 0; }
.hub-use .btn { margin-top: 8px; }
.hub-links { display: flex; flex-wrap: wrap; gap: 8px; }
.hub-reply { background: var(--bg); border-radius: 8px; padding: 12px; }
`
