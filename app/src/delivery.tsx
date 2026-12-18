import { useState } from 'react'
import data from './data/scorecard.json'
import { popState, type PopState } from './docent'
import { SITE } from './aeo'

// 12/18 밤 팀 “그들에게 성적표를 어떻게 받으시겠어요? 라는 걸 전달해주는 게 필요할 수도”:
// 처음 연락이 오면 받는 법을 한 번 묻고, 고른 꼴로 다음 날 아침 성적표 미리보기를 보여 준다. 숫자는 scorecard.json 그 밤 값.
// 12/19: 복사·고정 링크·캘린더 알림(.ics)은 지금 된다. 카톡·문자 자동 발송만 계획.
export const CHANNELS = ['카톡', '문자', '이메일'] as const
export const TIMES = ['아침 8시', '아침 10시', '점심 12시'] as const
export const TIME_HOURS: Record<(typeof TIMES)[number], number> = { '아침 8시': 8, '아침 10시': 10, '점심 12시': 12 }
export const STYLES = ['두 줄 요약', '카드 그림', '자세히(7칸)'] as const
export const WHO = ['사무국만', '참여 가게 사장님 모두'] as const
export const ASK = '성적표를 어떻게 받으시겠어요?'

type Words = Record<PopState, string>
type Night = (typeof data.places)[number]['nights'][number]

const md = (date: string) => { const [, m, d] = date.split('-'); return `${Number(m)}/${Number(d)}` }

/** 앱 안 주소(해시). App.tsx도 이 함수를 쓴다. */
export const url = (path: string, date: string) => '#' + path + '?night=' + date.replaceAll('-', '')
/** 그 장소·그 밤 성적표 고정 링크(개인 Vercel 별칭) */
export const placeLink = (code: string, date: string) => SITE + '/' + url('/place/' + code, date)

export function morningText(name: string, n: Night, words: Words, style: (typeof STYLES)[number]) {
  const {ratio, status} = n.metrics.population
  const verdict = words[popState(status)]
  const head = `[골목 성적표] ${name} ${md(n.date)} 밤`
  const line = ratio === null ? `사람: ${verdict}` : `사람: 평소의 ${ratio}배, ${verdict}`
  if (style === '자세히(7칸)') {
    const slots = n.slots.map(s => `${s.time} ${typeof s.population === 'number' ? s.population.toLocaleString('ko-KR') + '명' : '빈칸'}`).join(' · ')
    return [head, line, `밤 10시~새벽 1시 30분마다(서울시 추정 인구): ${slots}`, '원인은 말하지 않아요. 결제는 한 카드사 건수라 매출이 아니에요.']
  }
  return [head, line, '자세히 보기 → 링크']
}

/** 복사할 아침 글: 고른 채널·시간을 머리에, 링크 자리에 실제 고정 링크 */
export function copyText(name: string, n: Night, words: Words, style: (typeof STYLES)[number],
  channel: (typeof CHANNELS)[number], time: (typeof TIMES)[number], link: string) {
  const lines = morningText(name, n, words, style).map(l => l === '자세히 보기 → 링크' ? '자세히 보기 → ' + link : l)
  if (style === '자세히(7칸)') lines.push('자세히 보기 → ' + link)
  return [`(${channel} · 매일 ${time})`, ...lines].join('\n')
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
/** RFC 5545: 한 줄 75바이트 넘으면 접는다(글자 중간에서 자르지 않음) */
function fold(line: string) {
  const out: string[] = []
  let cur = '', size = 0
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length
    if (size + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0 }
    cur += ch; size += b
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** 매일 고른 시각(서울 시간)에 울리는 캘린더 알림. start=YYYY-MM-DD, stamp=UTC YYYYMMDDTHHMMSSZ */
export function icsText(name: string, time: (typeof TIMES)[number], link: string, start: string, stamp: string) {
  const at = start.replaceAll('-', '') + 'T' + String(TIME_HOURS[time]).padStart(2, '0') + '0000'
  const end = start.replaceAll('-', '') + 'T' + String(TIME_HOURS[time]).padStart(2, '0') + '1000'
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//golmok-scorecard//ko', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:golmok-${stamp}-${TIME_HOURS[time]}@golmok-scorecard`, `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Seoul:${at}`, `DTEND;TZID=Asia/Seoul:${end}`, 'RRULE:FREQ=DAILY',
    `SUMMARY:${esc(`골목 성적표 보기 · ${name}`)}`,
    `DESCRIPTION:${esc(`어젯밤 성적표: ${link}\n사람은 서울시 추정 인구, 결제는 한 카드사 건수예요. 원인을 뜻하지 않아요.`)}`,
    `URL:${link}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc('골목 성적표 보기')}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n')
}

/** 서울 날짜로 내일(YYYY-MM-DD) */
function tomorrowSeoul(now = new Date()) {
  return new Date(now.getTime() + 9 * 3600000 + 86400000).toISOString().slice(0, 10)
}

export function Delivery({code, date, words}: {code: string; date: string; words: Words}) {
  const place = data.places.find(p => p.code === code)
  const night = place?.nights.find(n => n.date === date)
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>('카톡')
  const [time, setTime] = useState<(typeof TIMES)[number]>('아침 8시')
  const [style, setStyle] = useState<(typeof STYLES)[number]>('두 줄 요약')
  const [who, setWho] = useState<(typeof WHO)[number]>('사무국만')
  const [done, setDone] = useState('')
  if (!place || !night) return null
  const pick = <T extends string>(label: string, list: readonly T[], value: T, set: (v: T) => void) =>
    <fieldset className="pick"><legend>{label}</legend>{list.map(v =>
      <button key={v} type="button" className={'chip' + (v === value ? ' on' : '')} aria-pressed={v === value} onClick={() => set(v)}>{v}</button>)}</fieldset>
  const lines = morningText(place.name, night, words, style)
  const link = placeLink(place.code, night.date)
  async function copy(what: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setDone(what + ' 복사했어요.')
    } catch {
      setDone(what + ' 복사가 안 됐어요. 직접 골라 복사해 주세요.')
    }
  }
  function download() {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    const blob = new Blob([icsText(place!.name, time, link, tomorrowSeoul(), stamp)], { type: 'text/calendar;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = `golmok-${place!.code}-${TIME_HOURS[time]}시.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
    setDone(`캘린더 알림 파일을 내려받았어요. 열면 매일 ${time}에 알려 줘요.`)
  }
  return <section className="panel stack delivery" aria-labelledby="delivery-title">
    <h2 id="delivery-title">{ASK}</h2>
    <p className="note">처음 연락이 오면 한 번만 물어요. 고른 대로 아침 글을 복사하거나, 그 장소 성적표 링크를 저장하거나, 매일 그 시간 캘린더 알림을 받을 수 있어요.</p>
    {pick('어디로', CHANNELS, channel, setChannel)}
    {pick('언제', TIMES, time, setTime)}
    {pick('어떻게', STYLES, style, setStyle)}
    {pick('누구에게', WHO, who, setWho)}
    <div className={'bubble bubble-' + channel}>
      <p className="bubble-meta">{channel} · {time} · {who}</p>
      {style === '카드 그림'
        ? <div className="score-card"><b>{place.name}</b><span>{md(night.date)} 밤</span><strong>{lines[1]}</strong><small>서울시 실시간 도시데이터로 채점 · 골목 성적표</small></div>
        : lines.map((l, i) => <p key={i}>{l}</p>)}
    </div>
    <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center'}}>
      <span className="chip chip-now">구현</span>
      <button type="button" className="btn" onClick={() => copy('아침 글을', copyText(place.name, night, words, style, channel, time, link))}>아침 글 복사</button>
      <button type="button" className="btn" onClick={() => copy('고정 링크를', link)}>고정 링크 복사</button>
      <button type="button" className="btn" onClick={download}>캘린더 알림 받기(.ics)</button>
    </div>
    <p className="note">고정 링크<br/><a href={link}>{link}</a></p>
    {done && <p className="note" role="status">{done}</p>}
    <p className="note"><span className="chip chip-plan">계획</span> 카톡·문자 자동 발송은 계획이에요. 지금은 복사해서 직접 보내요.</p>
  </section>
}
