import data from './data/scorecard.json'

type Metric = 'population' | 'payment'
export type NightValues = {date: string; slots: readonly Record<Metric, number | string | null>[]}
type Settings = {down: number; up: number; limit: 1 | 2 | 3}
export const defaults: Settings = {down: data.meta.thresholds[0], up: data.meta.thresholds[1], limit:3}
const numeric = (v: unknown): v is number => typeof v === 'number'

// 정확한 이진 반값(홀수/8)에서 Python round처럼 가까운 짝수 쪽을 쓴다.
function roundTo(raw: number, digits: number) {
  return Number.isInteger(raw * 8) && (raw * 8) % 2 === 1 && digits === 2
    ? Math.round(raw * 50) / 50 : Number(raw.toFixed(digits))
}

// 화면 값은 소수 둘째 자리. 반올림하면 판정과 어긋나 보일 때만 자리를 늘린다.
export function shownRatio(raw: number, low: number, high: number) {
  for (let digits = 2; digits <= 6; digits++) {
    const shown = roundTo(raw, digits)
    if ((shown >= high) === (raw >= high) && (shown <= low) === (raw <= low)) return shown
  }
  return raw
}

function metric(night: NightValues, history: NightValues[], key: Metric, settings: Settings) {
  const minimum = Math.min(2, settings.limit)
  const compared = history.filter(n => n.slots.filter(s => numeric(s[key])).length >= 4)
    .slice(0, settings.limit)
  const eligible = compared.map(n => n.slots.map(s => s[key]))
  const baseline = night.slots.map((_, i) => {
    const values = eligible.map(row => row[i]).filter(numeric).sort((a,b) => a-b)
    if (values.length < minimum) return null
    const middle = Math.floor(values.length / 2)
    return values.length % 2 ? values[middle] : (values[middle-1] + values[middle]) / 2
  })
  const values = night.slots.map(s => s[key])
  const count = values.filter(numeric).length
  const pairs = values.flatMap((v,i) => {
    const base = baseline[i]
    return numeric(v) && base !== null ? [[v, base]] : []
  })
  const reference = pairs.reduce((sum,p) => sum + p[1], 0)
  const total = pairs.reduce((sum,p) => sum + p[0], 0)
  let ratio: number | null = null
  let status: string
  if (key === 'payment' && values.every(v => v === '결제 자료 없음')) status = '결제 자료 없음'
  else if (count < 4) status = `판단 보류(7번 중 ${count}번)`
  else if (eligible.length < minimum) status = '비교할 밤 부족'
  else if (pairs.length < 4) status = '비교할 값 부족'
  else if (reference === 0) status = '기준이 0이라 비교 불가'
  else {
    const raw = total / reference
    // 판정은 반올림 전 값으로 한다(12/16, prep/score.py compare와 같은 규칙).
    status = raw >= settings.up ? '오름' : raw <= settings.down ? '내림' : '비슷'
    ratio = shownRatio(raw, settings.down, settings.up)
  }
  return {compared, total, reference, minimum, score:{baseline, nights:eligible.length, count, used:pairs.length, ratio, status}}
}

function label(people: string, pay: string) {
  if (pay === '결제 자료 없음') return pay
  if (people.startsWith('판단 보류')) return '인구 ' + people
  if (pay.startsWith('판단 보류')) return '결제 ' + pay
  if ([people,pay].includes('비교할 밤 부족')) return '비교할 밤 부족'
  if (people === '오름' && ['비슷','내림'].includes(pay)) return '사람만 온 밤(다음 행사 후보)'
  if (people === '오름' && pay === '오름') return '사람과 결제가 함께 늘어난 밤'
  return `사람 ${people} · 결제 ${pay}`
}

export function scoringSteps(night: NightValues, nights: readonly NightValues[], settings: Settings) {
  const weekday = new Date(night.date).getUTCDay()
  const history = nights.filter(n => n.date < night.date && new Date(n.date).getUTCDay() === weekday)
    .sort((a,b) => b.date.localeCompare(a.date))
  const population = metric(night, history, 'population', settings)
  const payment = metric(night, history, 'payment', settings)
  return {population,payment}
}

export function rejudge(night: NightValues, nights: readonly NightValues[], settings: Settings) {
  const steps = scoringSteps(night,nights,settings)
  const population = steps.population.score
  const payment = steps.payment.score
  return {metrics:{population,payment}, label:label(population.status,payment.status)}
}
