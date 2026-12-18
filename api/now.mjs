// 지금 값: 서울시 실시간 도시데이터(인구·상권 24곳, 날씨 한 곳)를 받아 짧게 줄여 돌려준다.
// 키는 Vercel 서버 환경 변수 SEOUL_API_KEY에만 있다(브라우저로 나가지 않음). 운영 주소의 CDN이 5분 동안 같은 답을 돌려준다.
import { liveScore } from '../app/src/livescore.ts'
import { defaults } from '../app/src/rejudge.ts'
import data from '../app/src/data/scorecard.json' with { type: 'json' }

export const CODES = ['POI083', 'POI059', 'POI015', 'POI009', 'POI088', 'POI091', 'POI002', 'POI024', 'POI025', 'POI093', 'POI003', 'POI095',
  'POI114', 'POI029', 'POI068', 'POI105', 'POI004', 'POI005', 'POI120', 'POI118', 'POI119', 'POI109', 'POI079', 'POI007']
const BASE = 'http://openapi.seoul.go.kr:8088'

// 서울시가 준 값은 정해진 꼴만 받는다(바꿔치기된 응답이 아무 문장이나 화면에 띄우지 못하게, 보안 점검 M3)
const num = v => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 5_000_000 ? n : null
}
const CONGEST = ['여유', '보통', '약간 붐빔', '붐빔']
const COMMERCE = ['한산한', '보통', '바쁜', '분주한']
const oneOf = list => v => (typeof v === 'string' && list.includes(v.trim()) ? v.trim() : null)
const congest = oneOf(CONGEST), commerceLevel = oneOf(COMMERCE)
const when = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v.trim()) ? v.trim() : null)

// 인구 응답 → { level, min, max, time, forecast:[{time, level, min, max}] }
// code를 주면 응답의 장소 코드가 같을 때만 받는다(맛보기 키는 어느 장소를 물어도 광화문 값을 돌려줬다, 12/16 확인).
export function parsePeople(body, code) {
  const row = body?.['SeoulRtd.citydata_ppltn']?.[0]
  if (!row || (code && row.AREA_CD !== code)) return null
  const forecast = (Array.isArray(row.FCST_PPLTN) ? row.FCST_PPLTN : []).slice(0, 24).map(f => ({
    time: when(f.FCST_TIME), level: congest(f.FCST_CONGEST_LVL), min: num(f.FCST_PPLTN_MIN), max: num(f.FCST_PPLTN_MAX),
  })).filter(f => f.time)
  return { level: congest(row.AREA_CONGEST_LVL), min: num(row.AREA_PPLTN_MIN), max: num(row.AREA_PPLTN_MAX), time: when(row.PPLTN_TIME), forecast }
}

// 상권 응답 → { level, time }. CMRCL_TIME '20261216 2230' → '2026-12-16 22:30'
export function parseCommerce(body, code) {
  const row = body?.LIVE_CMRCL_STTS
  if (!row || Array.isArray(row) || (code && body.AREA_CD !== code)) return null
  const t = typeof row.CMRCL_TIME === 'string' ? row.CMRCL_TIME.trim() : ''
  const m = t.match(/^(\d{4})(\d{2})(\d{2}) ?(\d{2})(\d{2})$/)
  return { level: commerceLevel(row.AREA_CMRCL_LVL), time: m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : null }
}

// 날씨(서울시 기상 현황): 전체 도시데이터 한 곳(광화문·덕수궁)에서 지금 기온·강수 형태·24시간 예보만 받는다. 안내 문구(PCP_MSG) 같은 글은 받지 않는다.
export const WEATHER_PLACE = 'POI009'
const PRECIP = ['없음', '비', '눈', '비/눈', '빗방울', '빗방울/눈날림', '눈날림', '진눈깨비']
const precip = oneOf(PRECIP)
const temp = v => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= -40 && n <= 50 ? n : null
}
const pct = v => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null
}
export function parseWeather(body, code = WEATHER_PLACE) {
  const c = body?.CITYDATA
  if (!c || c.AREA_CD !== code || !Array.isArray(c.WEATHER_STTS) || !c.WEATHER_STTS[0]) return null
  const w = c.WEATHER_STTS[0]
  const forecast = (Array.isArray(w.FCST24HOURS) ? w.FCST24HOURS : []).slice(0, 24).map(f => {
    const m = typeof f?.FCST_DT === 'string' ? f.FCST_DT.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/) : null
    return { time: m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : null, rain: pct(f?.RAIN_CHANCE), type: precip(f?.PRECPT_TYPE) }
  }).filter(f => f.time)
  return { place: code, time: when(w.WEATHER_TIME), temp: temp(w.TEMP), type: precip(w.PRECPT_TYPE), forecast }
}

// 응답 크기 상한(보안 점검 M3): content-length를 먼저 보고, 본문은 바이트로 다시 잰다.
export const MAX_BYTES = 200_000
export const WEATHER_MAX_BYTES = 400_000   // 전체 도시데이터 한 곳은 약 17만 바이트(12/16 확인)
async function get(url, ms, max = MAX_BYTES) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error('http ' + r.status)
  const declared = Number(r.headers?.get?.('content-length'))
  if (Number.isFinite(declared) && declared > max) throw new Error('too big')
  const text = await r.text()
  if (new TextEncoder().encode(text).length > max) throw new Error('too big')
  return JSON.parse(text)
}

export async function collectWeather(key, fetchJson = get, ms = 8000) {
  try {
    return parseWeather(await fetchJson(`${BASE}/${encodeURIComponent(key)}/json/citydata/1/5/${WEATHER_PLACE}`, ms, WEATHER_MAX_BYTES))
  } catch { return null }
}

export async function collect(key, fetchJson = get, ms = 8000) {
  const places = {}
  await Promise.all(CODES.map(async code => {
    const [p, c] = await Promise.allSettled([
      fetchJson(`${BASE}/${encodeURIComponent(key)}/json/citydata_ppltn/1/5/${code}`, ms).then(b => parsePeople(b, code)),
      fetchJson(`${BASE}/${encodeURIComponent(key)}/json/citydata_cmrcl/1/5/${code}`, ms).then(b => parseCommerce(b, code)),
    ])
    places[code] = { people: p.status === 'fulfilled' ? p.value : null, commerce: c.status === 'fulfilled' ? c.value : null }
  }))
  return places
}

// 따뜻한 함수 안에서 같은 답을 기억: 받으면 300초(CDN과 같게), 24곳 모두 실패면 30초. 받는 중에 온 요청은 같은 결과를 기다린다.
// GET만, 경로는 정확히 /api/now만 — OPTIONS·HEAD·/api/now/·/api/now.mjs가 CDN을 건너뛰어 서울시 키 한도를 쓰던 길을 막음(보안 점검 M1).
let memo = null
let inflight = null
const api = 'golmok/v1'
const failure = (code, message) => JSON.stringify({ api, error: { code, message } })
const upstream = failure('upstream', '서울시 자료를 받지 못했어요. 잠시 뒤 다시 시도해 주세요.')
function deny(res, status, code, message) {
  res.statusCode = status
  res.setHeader('Cache-Control', 'no-store')
  return res.end(failure(code, message))
}
const OK_CACHE = 'public, s-maxage=300, stale-while-revalidate=600'
export default async function handler(req, res) {
  const key = process.env.SEOUL_API_KEY
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return deny(res, 405, 'method', 'GET으로만 요청해 주세요.') }
  const place = /^\/api\/now\?place=(POI\d{3})$/.exec(req.url)?.[1]
  if ((req.url || '').includes('?') && !CODES.includes(place)) return deny(res, 400, 'bad_input', 'place에 자료에 있는 장소 코드 하나를 넣어 주세요.')
  if (!place && req.url !== '/api/now') return deny(res, 404, 'bad_input', '/api/now 주소로 요청해 주세요.')
  if (!key) return deny(res, 503, 'upstream', '서울시 자료를 받을 준비가 되지 않았어요.')
  const fresh = memo && Date.now() - memo.at < (memo.ok ? 300_000 : 30_000)
  if (!fresh) {
    inflight = inflight || Promise.all([collect(key), collectWeather(key)]).then(([places, weather]) => {
      const ok = Object.values(places).some(p => p.people || p.commerce)
      const body = ok ? JSON.stringify({
        api, kind: 'now', source: '서울시 실시간 도시데이터', rule: '채점 기준 v1',
        limit: '사람 수는 방문객 수와 같지 않고, 결제는 한 카드사 건수라 매출액이 아님. 원인은 말하지 않음.',
        fetchedAt: new Date().toISOString(), places, weather,
      }) : upstream
      memo = { at: Date.now(), ok, body }
    }, () => { memo = { at: Date.now(), ok: false, body: upstream } }).finally(() => { inflight = null })
    await inflight
  }
  res.statusCode = memo.ok ? 200 : 502
  res.setHeader('Cache-Control', memo.ok ? OK_CACHE : 'no-store')
  if (place && memo.ok) {
    const { places, weather, ...common } = JSON.parse(memo.body)
    const score = liveScore(places[place].people, data.places.find(p => p.code === place).nights, new Date())
    // 30초 CDN 캐시: 새 인스턴스가 몰려도 서울시 키 한도를 지킨다(보안 점검 M1).
    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=30')
    return res.end(JSON.stringify({ ...common, place, ...places[place], score,
      threshold: defaults.up, alert: score.verdict === '늘었음' }))
  }
  res.end(memo.body)
}
