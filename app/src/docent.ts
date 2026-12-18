/**
 * 첫 화면 지도 해설(도슨트, 12/18 팀 "지도 기반 도슨트"). 틀 문장만 쓰고 LLM은 쓰지 않는다.
 * 숫자는 곳 수만 센다(새 지표를 만들지 않는다). 원인(덕분·때문)과 줄 세우기(순위)는 말하지 않는다. 장소 나열은 가나다순.
 */
type Metric = { status: string }
type DocentNight = { date: string; label: string; metrics: { population: Metric; payment: Metric } }
export type DocentPlace = { code: string; name: string; nights: DocentNight[] }
export type PopState = 'up' | 'same' | 'down' | 'hold'

/** 사람 판정(metrics.population.status)을 지도 점 색 넷으로. 모르는 값은 판정 보류. */
export function popState(status: string): PopState {
  return status === '오름' ? 'up' : status === '비슷' ? 'same' : status === '내림' ? 'down' : 'hold'
}
/** 사람과 결제가 함께 늘어난 밤(지도 점 테두리 진함, 해설 둘째 줄) */
export const bothUp = (n: DocentNight) => n.metrics.population.status === '오름' && n.metrics.payment.status === '오름'
export const CANDIDATE = '사람만 온 밤(다음 행사 후보)'

/** 12월 17일(목) — 날짜·요일은 코드로 계산 */
export function nightDay(date: string) {
  const wk = new Intl.DateTimeFormat('ko-KR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date))
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일(${wk})`
}
/** 마지막 한글 글자의 받침으로 은/는 */
function topic(word: string) {
  const last = [...word].reverse().find(c => c >= '가' && c <= '힣')
  if (!last) return '은(는)'
  return (last.charCodeAt(0) - 0xac00) % 28 ? '은' : '는'
}
// 쉼표로 잇는다: «광화문·덕수궁»처럼 이름 안에 ·가 있어 ·로 이으면 곳 수가 틀려 보인다
const join = (names: string[]) => [...names].sort((a, b) => a.localeCompare(b, 'ko')).join(', ')

export function docent(places: DocentPlace[], date: string): string[] {
  const rows = places.flatMap(p => {
    const n = p.nights.find(n => n.date === date)
    return n ? [{ p, n }] : []
  })
  const up = rows.filter(({ n }) => popState(n.metrics.population.status) === 'up')
  const both = up.filter(({ n }) => bothUp(n))
  const only = rows.filter(({ n }) => n.label === CANDIDATE)
  const held = rows.filter(({ n }) => popState(n.metrics.population.status) === 'hold')
  const lines: string[] = []
  const head = `${nightDay(date)} 밤, ${rows.length}곳 가운데 사람이 평소 같은 요일 밤보다 늘어난 곳은 `
  lines.push(up.length ? `${head}${up.length}곳입니다: ${join(up.map(r => r.p.name))}.` : `${head}없었습니다.`)
  if (both.length) lines.push(`그중 결제도 같이 늘어난 곳은 ${join(both.map(r => r.p.name))}입니다.`)
  if (only.length) {
    const names = join(only.map(r => r.p.name))
    lines.push(`${names}${topic(names)} 사람은 늘었는데 결제는 늘지 않았습니다. 다음 행사 때 영업 시간이나 안내를 바꿔 볼 후보입니다.`)
  }
  if (held.length) {
    const late = held.filter(({ n }) => n.metrics.population.status.startsWith('판단 보류')).length
    const why = late === held.length ? '자료가 덜 들어와' : late === 0 ? '비교할 같은 요일 밤이 모자라' : '자료가 덜 들어오거나 비교할 밤이 모자라'
    lines.push(`${why} ${held.length}곳은 판정을 미뤘습니다.`)
  }
  if (lines.length < 2) {
    // 12/18 검증: 점은 보기만 하므로 «누르면» 문장 대신 나머지 곳 판정을 센다
    const down = rows.filter(({ n }) => popState(n.metrics.population.status) === 'down').length
    const same = rows.filter(({ n }) => popState(n.metrics.population.status) === 'same').length
    lines.push(down ? `사람이 평소보다 줄어든 곳은 ${down}곳이고, ${same}곳은 비슷했습니다.` : `나머지 ${same}곳은 평소와 비슷했습니다.`)
  }
  return lines
}
