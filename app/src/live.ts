// 지금 값: 운영 주소의 /api/now(서울시 실시간 도시데이터를 서버가 대신 받아 줌)를 연다.
// 인터넷이 없거나 저장본(파일)으로 열면 받지 못하고, 화면은 지난 같은 요일 보통 모습만 보인다.
import { useEffect, useState } from 'react'

export type LivePeople = { level: string | null; min: number | null; max: number | null; time: string | null; forecast: { time: string; level: string | null; min: number | null; max: number | null }[] }
export type LivePlace = { people: LivePeople | null; commerce: { level: string | null; time: string | null } | null }
export type LiveWeather = { place: string; time: string | null; temp: number | null; type: string | null; forecast: { time: string; rain: number | null; type: string | null }[] }
export type Live = { fetchedAt: string; source: string; places: Record<string, LivePlace>; weather?: LiveWeather | null }
export type LiveState = { state: 'loading' } | { state: 'fail' } | { state: 'ok'; live: Live }

export const STALE_MINUTES = 90

// '2026-12-16 22:15'(서울 시각) → Date
export function seoulTime(t: string): Date { return new Date(t.replace(' ', 'T') + ':00+09:00') }
export function isStale(t: string | null, now: Date): boolean {
  if (t === null) return true
  const at = seoulTime(t).getTime()
  return Number.isNaN(at) || now.getTime() - at > STALE_MINUTES * 60_000
}
// 오늘 요일을 볼 때만 «지금» 줄을 붙인다(다른 요일 화면에 오늘 값을 붙이지 않음)
export function showLive(ls: LiveState, weekday: number, today: number): ls is { state: 'ok'; live: Live } { return ls.state === 'ok' && weekday === today }
export const clock = (t: string | null) => (t ? t.slice(11, 16) : null)
export const middle = (min: number | null, max: number | null) => (min === null || max === null ? null : Math.round((min + max) / 2))

// 이번 밤 새벽 1시 예측(서울시 FCST): 사람 값 시각 뒤에 오는 첫 «01:00»만
export function forecastAtOne(p: LivePeople | null) {
  if (!p || !p.time) return null
  const f = p.forecast.find(f => f.time.endsWith(' 01:00') && f.time > p.time!)
  return f ? { level: f.level, people: middle(f.min, f.max) } : null
}

export function parseLive(body: unknown): Live | null {
  const b = body as Partial<Live> | null
  if (!b || typeof b !== 'object' || typeof b.fetchedAt !== 'string' || !b.places || typeof b.places !== 'object') return null
  const w = b.weather as LiveWeather | null | undefined
  const weather = w && typeof w === 'object' && Array.isArray(w.forecast) ? w : null
  return { fetchedAt: b.fetchedAt, source: typeof b.source === 'string' ? b.source : '서울시 실시간 도시데이터', places: b.places as Record<string, LivePlace>, weather }
}

export async function fetchLive(ms = 6000): Promise<Live | null> {
  try {
    const r = await fetch('/api/now', { signal: AbortSignal.timeout(ms) })
    if (!r.ok) return null
    return parseLive(await r.json())
  } catch { return null }
}

export function useLive(): LiveState {
  const [s, setS] = useState<LiveState>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    fetchLive().then(live => { if (alive) setS(live ? { state: 'ok', live } : { state: 'fail' }) })
    return () => { alive = false }
  }, [])
  return s
}

// 지금 날씨 한 줄(서울시 기상 현황, 광화문·덕수궁 기준): 기온·비나 눈·앞으로 3시간 가장 높은 비 올 확률. 값이 없거나 오래됐으면 그대로 말한다.
export function weatherNow(w: LiveWeather | null | undefined, now: Date): string {
  if (!w || !w.time) return '지금 날씨를 받지 못했어요.'
  if (isStale(w.time, now)) return `지금 날씨 값이 오래됐어요(서울시 ${clock(w.time)}).`
  const parts: string[] = []
  if (w.temp !== null) parts.push(`${w.temp}°C`)
  if (w.type) parts.push(w.type === '없음' ? '비나 눈 없음' : w.type)
  // 창은 지금부터 3시간(관측이 늦게 보여도 지난 예보를 넣지 않음): 지금 < 예보 시각 ≤ 지금+3시간
  const start = now.getTime(), end = start + 3 * 3600_000
  const rains = w.forecast.filter(f => f.rain !== null && seoulTime(f.time).getTime() > start && seoulTime(f.time).getTime() <= end).map(f => f.rain as number)
  if (rains.length) parts.push(`앞으로 3시간 비 올 확률 최대 ${Math.max(...rains)}%`)
  return `지금 날씨(서울시 ${clock(w.time)}, 광화문·덕수궁 기준) · ${parts.join(' · ') || '값 없음'}`
}
