import registry from './data/registry.json'
import data from './data/scorecard.json'
export const TIME_ASK = '몇 시까지 여셨어요?'
export const PLACE_ASK = '몇 월 며칠 밤, 어느 골목 일인가요?'
export type Channel = '카톡' | '문자' | '인스타 DM' | '이메일' | '사진' | '직접 입력'
export type Role = '사무국' | '사장님' | '구청'
export type Status = '확인됨' | '상인회 말' | '보류'
type TimeKind = 'end' | 'start' | 'range' | 'shot' | 'none'

export type HubMessage = { id: string; channel: Channel; role: Role; received: string; text: string }

export const MESSAGES: HubMessage[] = [
  { id: 'photo-gwang', channel: '사진', role: '사무국', received: '2026-12-12 22:18', text: '사진 1장: 골목 입구 안내판. 찍힌 시각 22:10. 간판 글자에 광화문·덕수궁.' },
  { id: 'dm-seongsu', channel: '인스타 DM', role: '사장님', received: '2026-12-13 08:05', text: '성수카페거리 어제 가게앞에서 버스킹했어요🎶 사람 많았음ㅋㅋ' },
  { id: 'sms-bukchang', channel: '문자', role: '사장님', received: '2026-12-13 09:40', text: '북창동 12/12 밤 10시부터 할인 했어요. 가게 4곳 😅' },
  { id: 'kakao-myeong', channel: '카톡', role: '사장님', received: '2026-12-18 08:48', text: '명동 12/17에 9시쯤까지 열었는데 애매하죠😅 가게 5곳' },
  { id: 'kakao-jamsil', channel: '카톡', role: '사무국', received: '2026-12-18 09:14', text: '잠실역 어제밤 11시까지 열었음요😊 가께 8곳 같이 했어요' },
  { id: 'mail-hong', channel: '이메일', role: '사무국', received: '2026-12-18 10:02', text: '홍대 12월 17일 목요일 밤 11시까지 영업 연장했습니다. 참여 가게 6곳.' },
  { id: 'sms-hong', channel: '문자', role: '사장님', received: '2026-12-18 10:06', text: '홍대 어제 12시까지 열었어요~ 가게는 11곳임 ㅎㅎ' },
  { id: 'mail-seongsu', channel: '이메일', role: '구청', received: '2026-12-18 11:20', text: '성수카페거리 12/17 목 밤, 거리 정비했습니다. 22:30부터 23:30까지요.' },
]

export type HubRow = {
  id: string
  channel: Channel
  role: Role
  received: string
  text: string
  date: string | null
  place: string | null
  placeCode: string | null
  kind: string
  time: string | null
  timeEnd: string | null
  timeLabel: string | null
  timeKind: TimeKind
  shops: string | null
  evidence: string
  photoOk: boolean
  status: Status
  ask: string | null
  conflict: boolean
  scored: boolean
  peopleRatio: number | null
  peopleStatus: string
  payRatio: number | null
  payStatus: string
}

const SHORTS: [string, string][] = [
  ['북창동', '북창동 먹자골목'],
  ['홍대', '홍대 관광특구'],
  ['명동', '명동 관광특구'],
  ['성수', '성수카페거리'],
  ['건대', '건대입구역'],
  ['이태원', '이태원 관광특구'],
  ['동대문역', '동대문역'],
  ['가로수길', '가로수길'],
  ['사당', '사당역'],
]

const pad = (n: number) => String(n).padStart(2, '0')

export function dayName(date: string) {
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))
}
export function weekName(date: string) {
  return new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))
}

/** App.percent와 같은 자리 규칙. 화면 배수를 %로 바꿀 때 판정과 어긋나지 않게. */
export function percentOf(value: number) {
  const places = Math.max(0, Math.min(4, (String(value).split('.')[1] ?? '').length - 2))
  return Number((Math.abs(value - 1) * 100).toFixed(places))
}

export function ratioWords(ratio: number | null, status: string) {
  if (ratio === null) return status
  const word = status === '오름' ? '늘었음' : status === '내림' ? '줄었음' : status === '비슷' ? '비슷' : status
  const p = percentOf(ratio)
  if (p === 0) return `0%(${word})`
  return `${ratio > 1 ? '+' : '−'}${p}%(${word})`
}

function speak(time: string) {
  const [hs, ms] = time.split(':')
  const h = Number(hs)
  const spoken = h === 0 || h === 24 ? 12 : h > 12 ? h - 12 : h
  return ms === '00' ? `${spoken}시` : `${spoken}시 ${ms}분`
}

function shiftNight(line: string, hour: number) {
  let h = hour >= 24 ? hour - 24 : hour
  if (/밤|저녁/.test(line) && h >= 1 && h <= 12) h += 12
  if (h >= 24) h -= 24
  return h
}

function clock(line: string, hour: number, minute: number) {
  return pad(shiftNight(line, hour)) + ':' + pad(minute)
}

function parseWhen(line: string): { time: string | null; timeEnd: string | null; timeLabel: string | null; timeKind: TimeKind } {
  if (/쯤|인가|늦게까지/.test(line)) return { time: null, timeEnd: null, timeLabel: null, timeKind: 'none' }
  const range = line.match(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)\s*(?:부터|~|-|–|에서)\s*([01]?\d|2[0-3]):([0-5]\d)/)
  if (range) {
    const start = clock(line, Number(range[1]), Number(range[2]))
    const end = clock(line, Number(range[3]), Number(range[4]))
    return { time: start, timeEnd: end, timeLabel: `${start}~${end}`, timeKind: 'range' }
  }
  const base = line.match(/(?<!\d)([01]?\d|2[0-4])\s*시(?:\s*(\d+)분|\s*(반))?/)
  if (base) {
    const h = Number(base[1]), m = base[3] ? 30 : Number(base[2] ?? 0)
    if (m > 59 || (h === 24 && m)) return { time: null, timeEnd: null, timeLabel: null, timeKind: 'none' }
    const time = clock(!/새벽|오전/.test(line) && (h === 12 || parseKind(line) === '영업 연장') ? '밤' : line, h, m)
    const timeKind: TimeKind = /찍힌 시각/.test(line) ? 'shot' : /까지/.test(line) ? 'end' : /부터/.test(line) ? 'start' : 'end'
    return { time, timeEnd: null, timeLabel: time, timeKind }
  }
  const hm = line.match(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)/)
  if (hm) {
    const time = clock(line, Number(hm[1]), Number(hm[2]))
    return { time, timeEnd: null, timeLabel: time, timeKind: /찍힌 시각/.test(line) ? 'shot' : /부터/.test(line) ? 'start' : 'end' }
  }
  return { time: null, timeEnd: null, timeLabel: null, timeKind: 'none' }
}

export function parseKind(line: string) {
  if (/할인|쿠폰/.test(line)) return '할인·쿠폰'
  if (/정비|청소/.test(line)) return '거리 정비'
  const kind = /열었|연장|늦게까지|영업/.test(line) ? '영업 연장'
    : /안내|표지|현수막|지도/.test(line) ? '안내'
    : /공연|행사|버스킹|축제|이벤트/.test(line) ? '행사' : '기타'
  if (kind === '영업 연장') return '영업 연장'
  if (kind === '안내') return '안내·홍보'
  if (kind === '행사') return '행사·공연'
  return '기타'
}

function parseDate(text: string, received: string) {
  const day = received.slice(0, 10)
  const year = day.slice(0, 4)
  const written = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) || text.match(/(\d{1,2})\s*\/\s*(\d{1,2})/)
  if (written) {
    const date = `${year}-${pad(Number(written[1]))}-${pad(Number(written[2]))}`
    return Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date) ? date : null
  }
  const base = new Date(day + 'T00:00:00Z')
  if (text.includes('어제')) base.setUTCDate(base.getUTCDate() - 1)
  else if (text.includes('내일')) base.setUTCDate(base.getUTCDate() + 1)
  else if (!text.includes('오늘') && Number(received.slice(11, 13)) < 3) base.setUTCDate(base.getUTCDate() - 1)
  return base.toISOString().slice(0, 10)
}

function parsePlace(text: string) {
  const matches = data.places.filter(p => text.includes(p.name) ||
    SHORTS.some(([short, name]) => p.name === name && text.includes(short)))
  if (matches.length === 1) return matches[0]
  return null
}

function parseShops(line: string) {
  const about = line.match(/([+-]?\d+(?:\.\d+)?)\s*곳\s*쯤/)
  if (about) return `약 ${about[1]}곳`
  const n = line.match(/([+-]?\d+(?:\.\d+)?)\s*곳/)
  return n ? `${n[1]}곳` : null
}

function parseEvidence(line: string, channel: Channel) {
  const photo = line.match(/사진\s*(\d{1,2})\s*장/)
  const shot = line.match(/찍힌 시각\s*(\d{1,2}:\d{2})/)
  const parts: string[] = []
  if (photo) parts.push(`사진 ${photo[1]}장`)
  else if (channel === '사진') parts.push('사진 1장')
  if (shot) parts.push(`찍힌 시각 ${shot[1]}`)
  return parts.length ? parts.join(' · ') : '없음'
}

function inNight(time: string) {
  const [h, m] = time.split(':').map(Number)
  const mins = h * 60 + m
  return mins >= 22 * 60 || mins <= 60
}

function scoreFor(code: string, date: string) {
  const place = data.places.find(p => p.code === code)
  const night = place?.nights.find(n => n.date === date)
  if (!place || !night) return null
  const judged = night
  return {
    peopleRatio: judged.metrics.population.ratio,
    peopleStatus: judged.metrics.population.status,
    payRatio: judged.metrics.payment.ratio,
    payStatus: judged.metrics.payment.status,
  }
}

export function buildRows(messages: readonly HubMessage[] = MESSAGES): HubRow[] {
  const draft = messages.map(m => {
    const place = parsePlace(m.text)
    const date = parseDate(m.text, m.received)
    const when = parseWhen(m.text)
    const score = place && date ? scoreFor(place.code, date) : null
    const photo = /사진\s*\d+\s*장/.test(m.text) || m.channel === '사진'
    const sign = /간판|포스터|현수막/.test(m.text)
    return {
      ...m, ...when, date, shops: parseShops(m.text), evidence: parseEvidence(m.text, m.channel),
      place: place?.name ?? null, placeCode: place?.code ?? null, kind: parseKind(m.text),
      photoOk: !!(score && when.time && photo && sign && inNight(when.time)),
      scored: !!score,
      peopleRatio: score?.peopleRatio ?? null,
      peopleStatus: score?.peopleStatus ?? '값 없음',
      payRatio: score?.payRatio ?? null,
      payStatus: score?.payStatus ?? '값 없음',
    }
  })
  const groups = new Map<string, number[]>()
  draft.forEach((row, i) => {
    if (!row.placeCode || !row.date || !row.scored) return
    const key = row.placeCode + '|' + row.date
    groups.set(key, [...(groups.get(key) ?? []), i])
  })
  const conflicted = new Set<number>()
  const agreed = new Set<number>()
  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue
    const group = idxs.map(i => draft[i])
    const times = [...new Set(group.map(g => g.time).filter((t): t is string => !!t))]
    const shops = [...new Set(group.map(g => g.shops).filter((s): s is string => !!s))]
    const kinds = [...new Set(group.map(g => g.kind))]
    if (times.length > 1 || shops.length > 1 || kinds.length > 1) idxs.forEach(i => conflicted.add(i))
    else if (times.length === 1 && group.filter(g => g.time).length >= 2) idxs.forEach(i => { if (draft[i].time) agreed.add(i) })
  }
  return draft.map((row, i) => {
    const conflict = conflicted.has(i)
    let status: Status
    let ask: string | null = null
    if (!row.scored) { status = '보류'; ask = PLACE_ASK }
    else if (conflict) status = '보류'
    else if (!row.time) { status = '보류'; ask = TIME_ASK }
    else if (agreed.has(i) || row.photoOk) status = '확인됨'
    else status = '상인회 말'
    return { ...row, conflict, status, ask }
  })
}

export function intakeText(text: string, received: string, role: Role = '사장님') {
  return buildRows([{ id: 'once', channel: '직접 입력', role, received, text }])[0]
}

function peopleBit(row: HubRow) {
  return ratioWords(row.peopleRatio, row.peopleStatus)
}
function payBit(row: HubRow) {
  if (row.payRatio === null) return `${row.payStatus}라 배수가 없어요`
  return `${ratioWords(row.payRatio, row.payStatus)}였어요`
}
function activity(row: HubRow) {
  if (row.timeKind === 'shot') return `${row.kind}를 하셨네요. 찍힌 시각은 ${row.timeLabel}이에요`
  if (row.timeKind === 'range' && row.time && row.timeEnd) return `${speak(row.time)}부터 ${speak(row.timeEnd)}까지 ${row.kind}하셨네요`
  if (row.timeKind === 'start' && row.time) return `${speak(row.time)}부터 ${row.kind}하셨네요`
  return `${row.time ? speak(row.time) : ''}까지 ${row.kind}하셨네요`
}

export function replyText(row: HubRow, mates: HubRow[] = []) {
  if (!row.scored || !row.place || !row.date) return `기록을 받았어요. ${row.ask ?? PLACE_ASK}`
  const who = `○○ 골목 상인회님(예시)`
  const day = dayName(row.date)
  const wd = weekName(row.date)
  if (row.conflict) {
    const both = (mates.length ? mates : [row]).map(m => m.text).join(' / ')
    return `${who}, ${day} 밤 이야기가 서로 다릅니다. 둘 다 남겨 두고 보류해요. ${both}. 그 밤 사람은 평소 ${wd}보다 ${peopleBit(row)}, 결제는 ${payBit(row)}. 해 본 일 시각은 말이 달라 이 숫자에 붙이지 않아요. 원인이라는 뜻은 아니에요.`
  }
  if (row.time === null) return `${who}, ${day} 밤 기록을 받았어요. 시각이 빠졌어요. ${row.ask}`
  return `${who}, ${day} 밤 ${activity(row)}. 그 밤 사람은 평소 ${wd}보다 ${peopleBit(row)}, 결제는 ${payBit(row)}. 원인이라는 뜻은 아니에요.`
}

export function seoulStamp(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour').padStart(2, '0')}:${get('minute').padStart(2, '0')}`
}

export type RecordRow = Pick<HubRow, 'date'|'place'|'timeLabel'|'shops'|'evidence'|'role'|'received'|'status'|'ask'> & { kind: string | null }

export const context = {
  places: data.places.map(p => p.name),
  kinds: ['영업 연장', '행사', '할인', '공연', '거리 정비', '기타'],
  registry,
}
/** 그 밤 다른 곳도 함께 늘었는지 센다. 상인회 말과 상관없이 서울시 자료로만, 판정한 곳(늘었음·비슷·줄었음)만, 이 골목은 빼고 센다. */
export function sameNight(date: string, except?: string) {
  const judged = data.places.filter(p => p.code !== except).map(p => scoreFor(p.code, date))
    .filter(s => s && ['오름', '비슷', '내림'].includes(s.peopleStatus as string))
  if (!judged.length) return ''
  const up = judged.filter(s => s!.peopleStatus === '오름').length
  const who = except ? `다른 ${judged.length}곳` : `${judged.length}곳`
  return ` 같은 밤 ${who} 중 ${up ? up + '곳이 같이 늘었어요' : '같이 늘어난 곳은 없었어요'}${up * 2 >= judged.length ? '(서울 여러 곳이 함께 오른 밤)' : ''}.`
}

/** 개인정보로 보일 만한 것은 AI로 보내기 전에 지운다: 전화, 이메일, 주민번호 꼴, 숫자 10자리 넘는 계좌·카드 꼴 */
export function cleanText(raw: string) {
  return raw
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '')
    .replace(/\d{6}[- ]?[1-8]\d{6}/g, '')
    .replace(/(?:\+82|0)\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}/g, '')
    .replace(/\d(?:[\d -]*\d){9,}/g, '')
}

function extension(row: RecordRow) {
  if (!row.date || !row.timeLabel || row.kind !== '영업 연장') return ''
  const weekday = new Date(row.date).getUTCDay()
  const closing = new Set(registry.filter(s => s.place === row.place).map(s => s.closing[weekday]))
  if (closing.size !== 1) return ''
  const [usual] = closing
  function minutes(clock: string) {
    const [h,m] = clock.split(':').map(Number)
    return (h < 4 ? h + 24 : h) * 60 + m
  }
  const diff = minutes(row.timeLabel.split('~').at(-1)!) - minutes(usual)
  const duration = [diff >= 60 && Math.floor(diff/60)+'시간', diff%60 && diff%60+'분'].filter(Boolean).join(' ')
  return diff > 0 ? ' 평소보다 '+duration+' 연장. 등록 정보 사용: 평소 마감 '+usual : ''
}

const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
function validDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

// 증빙·역할·접수 시각은 모델이 바꿀 수 없다.
export function processText(raw: string, received: string, role: Role, ai?: Record<string, unknown>) {
  const text = cleanText(raw)
  const parsed = intakeText(text, received, role)
  const explicit = /오늘|어제|내일|\d\s*(?:월|\/)/.test(text)
  const kind = parsed.kind === '행사·공연' ? (/공연|버스킹/.test(text) ? '공연' : '행사')
    : parsed.kind === '할인·쿠폰' ? '할인' : parsed.kind === '영업 연장' || parsed.kind === '거리 정비' ? parsed.kind : '기타'
  const unknown = kind === '기타' && !text.includes('기타')
  const invalidCount = !!parsed.shops && !/^(?:약 )?(?:[1-9]\d?|[12]\d\d|300)곳$/.test(parsed.shops)
  const needsAI = !parsed.place || !explicit || !parsed.date || unknown || invalidCount || /쯤|인가|늦게까지/.test(text)
  const row: RecordRow = {
    date: parsed.date, place: parsed.place, kind: unknown ? null : kind, timeLabel: parsed.timeLabel,
    shops: invalidCount ? null : parsed.shops, evidence: parsed.evidence, role, received, status:'보류', ask:null,
  }
  if (explicit && row.date && parsed.time && parsed.time < '03:00' && !/밤|저녁|12\s*시/.test(text)) {
    const calendar = new Date(row.date)
    calendar.setUTCDate(calendar.getUTCDate()-1)
    row.date = calendar.toISOString().slice(0,10)
  }
  const keys = ['date','place','kind','timeLabel','shops','evidence','role','received'] as const
  const sources: Record<string,string> = {}
  for (const key of keys) sources[key] = row[key] && row[key] !== '없음' ? '규칙으로 읽음' : '못 읽음(되묻기)'
  let invalid = invalidCount
  function fill(key: 'place'|'date'|'kind'|'timeLabel'|'shops', valid: (s:string)=>boolean) {
    if (!ai || (row[key] && !(key === 'date' && !explicit)) || ai[key] == null) return
    const value = ai[key]
    if (key === 'shops' && typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 300)
      row[key] = value+'곳'
    else if (typeof value === 'string' && valid(value)) row[key] = value
    else {
      row[key] = null
      invalid = true
    }
    sources[key] = row[key] ? 'AI가 읽음' : '못 읽음(되묻기)'
  }
  fill('place', value=>context.places.includes(value))
  fill('date', validDate)
  fill('kind', value=>context.kinds.includes(value))
  fill('timeLabel', value=>clockPattern.test(value))
  fill('shops', ()=>false)
  const { date, place, timeLabel } = row
  const code = data.places.find(p=>p.name === place)?.code
  const score = code && date ? scoreFor(code,date) : null
  row.ask = !place || !date ? PLACE_ASK : !row.kind ? '무슨 일을 하셨나요?' : !timeLabel ? TIME_ASK
    : invalid ? '참여 가게 수를 확인해 주세요.' : null
  if (!row.ask && score) row.status = '상인회 말'
  const verdict = score?.peopleStatus === '오름' ? '늘었음' : score?.peopleStatus === '내림' ? '줄었음' : score?.peopleStatus
  const result = score?.peopleRatio == null ? verdict : `평소의 ${score.peopleRatio}배(${verdict})`
  const time = parsed.timeKind === 'range' ? timeLabel : timeLabel ? speak(timeLabel) +
    (parsed.timeKind === 'start' ? '부터' : '까지') : ''
  const reply = row.ask ?? `${place} 골목, ${date?.slice(5).replace('-', '/')} 밤 ${time} ${row.kind} — ${score ? '그 밤 사람은 ' + result + (score.peopleStatus === '오름' && date ? sameNight(date, code) : '') : date && date > latestNight() ? '그 밤 자료가 아직 다 모이지 않아 다음 날 아침 성적표에 붙어요. 운영실에 시험 입력으로 표시돼요.' : '그 밤 성적표가 아직 없어요.'}`
  return { row, score, reply: reply + (parsed.timeKind === 'start' ? '' : extension(row)), sources, needsAI }
}

/** 자료가 있는 가장 최근 밤(모든 곳 중 최대) */
export function latestNight() { return data.places.reduce((m, p) => p.nights[0] && p.nights[0].date > m ? p.nights[0].date : m, '') }

export function evaluateCases(cases: { text: string; received: string; role: string; expected: Record<string, unknown> }[]) {
  return cases.map(({ text, received, role, expected }) => {
    const { row } = processText(text, received, role as Role)
    const errors = Object.entries(expected).filter(([key, value]) => row[key as keyof RecordRow] !== value)
      .map(([key, value]) => ({ key, expected: value, actual: row[key as keyof RecordRow] }))
    return { text, errors }
  })
}

export function tonightRows(rows: RecordRow[], now = new Date()) {
  // date는 밤 시작일이다. 서울 시각 새벽 3시부터 새 밤으로 계산한다.
  const day = seoulStamp(new Date(now.getTime()-3*3600000)).slice(0,10)
  return rows.filter(r=>r.date===day && r.place && r.kind && !r.ask &&
    /^(?:1[89]|2[0-3]|0[0-2]):[0-5]\d(?:~|$)/.test(r.timeLabel ?? ''))
}

export type Stats = { byPlace: [string, number][]; byKind: [string, number][]; byStatus: [string, number][]; byAsk: [string, number][]; senders: number; byDay: [string, number][] }
export type RecordsData = { total: number; today: number; tonight?: RecordRow[]; recent: RecordRow[]; stats?: Stats }
export type Receipt = ReturnType<typeof processText> & { notice?: string; saved: boolean; reason?: string; records?: RecordsData }

/** 이 브라우저의 보낸 사람 번호(임의, 이 브라우저에만 저장). 서버는 되돌릴 수 없는 열쇠만 남긴다. */
export function senderId() {
  try {
    let id = localStorage.getItem('golmok-sender')
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) { id = crypto.randomUUID().replace(/-/g, ''); localStorage.setItem('golmok-sender', id) }
    return id
  } catch { return undefined }
}
export function myKey(me?: string | null) {
  if (me && /^[0-9a-f]{16}$/.test(me)) return me
  try { const k = localStorage.getItem('golmok-who'); return k && /^[0-9a-f]{16}$/.test(k) ? k : null } catch { return null }
}
export type MineData = { total: number; recent: RecordRow[] }
export async function requestMine(who: string): Promise<MineData> {
  const response = await fetch('/api/records?who=' + who, { signal: AbortSignal.timeout(8000) })
  const data = await response.json()
  if (!response.ok || data.api !== 'golmok/v1' || data.kind !== 'mine') throw new Error('내 기록을 불러오지 못했어요.')
  return data
}
export async function requestHub(input?: { text: string; role: Role }) {
  const kind = input ? 'intake' : 'records'
  const response = await fetch('/api/' + kind, {
    signal: AbortSignal.timeout(8000),
    ...(input ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, sender: senderId() }) } : {})
  })
  const data = await response.json()
  if (!response.ok || data.api !== 'golmok/v1' || data.kind !== kind)
    throw new Error(data.error?.message || '서버 응답을 확인할 수 없어요.')
  if (input && typeof data.who === 'string' && /^[0-9a-f]{16}$/.test(data.who)) try { localStorage.setItem('golmok-who', data.who) } catch { /* 저장 못 해도 보내기는 됨 */ }
  return data
}
