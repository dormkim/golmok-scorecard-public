import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { forecastAtOne, isStale, parseLive, showLive, weatherNow, type Live, type LiveState } from './live'
import { Tonight } from './App'
// @ts-expect-error — 서버 함수는 순수 JS(.mjs)
import handler, { CODES, MAX_BYTES, WEATHER_MAX_BYTES, collect, collectWeather, parseCommerce, parsePeople, parseWeather } from '../../api/now.mjs'
import data from './data/scorecard.json'
declare const process: { env: Record<string, string | undefined> }

const ppl = { 'SeoulRtd.citydata_ppltn': [{ AREA_CD: 'POI009', AREA_CONGEST_LVL: '여유', AREA_PPLTN_MIN: '12000', AREA_PPLTN_MAX: '14000', PPLTN_TIME: '2026-12-16 22:15',
  FCST_PPLTN: [{ FCST_TIME: '2026-12-16 23:00', FCST_CONGEST_LVL: '여유', FCST_PPLTN_MIN: '9500', FCST_PPLTN_MAX: '10000' },
    { FCST_TIME: '2026-12-17 01:00', FCST_CONGEST_LVL: '여유', FCST_PPLTN_MIN: '4000', FCST_PPLTN_MAX: '4500' }] }] }
const cmr = { AREA_CD: 'POI009', LIVE_CMRCL_STTS: { AREA_CMRCL_LVL: '바쁜', CMRCL_TIME: '20261216 2230' } }

describe('서버: 서울시 응답 줄이기', () => {
  it('24곳 목록이 자료의 장소와 같다', () => {
    expect([...CODES].sort()).toEqual(data.places.map(p => p.code).sort())
  })
  it('인구·상권 응답을 짧게, 숫자 아닌 값은 null', () => {
    const p = parsePeople(ppl)
    expect([p.level, p.min, p.max, p.time, p.forecast.length]).toEqual(['여유', 12000, 14000, '2026-12-16 22:15', 2])
    expect(parseCommerce(cmr)).toEqual({ level: '바쁜', time: '2026-12-16 22:30' })
    expect(parsePeople({})).toBeNull()
    expect(parseCommerce({ RESULT: { CODE: 'INFO-200' } })).toBeNull()
    expect(parsePeople({ 'SeoulRtd.citydata_ppltn': [{ AREA_PPLTN_MIN: '', AREA_PPLTN_MAX: 'x' }] })!.min).toBeNull()
  })
  it('한 곳이 실패해도 나머지는 받고, 실패한 칸은 null', async () => {
    const fake = async (url: string) => {
      if (url.includes('POI007')) throw new Error('timeout')
      return url.includes('citydata_ppltn') ? ppl : cmr   // 어느 곳을 물어도 POI009 응답(맛보기 키처럼)
    }
    const places = await collect('k', fake)
    expect(Object.keys(places)).toHaveLength(24)
    expect(places.POI007).toEqual({ people: null, commerce: null })
    expect(places.POI009.commerce.level).toBe('바쁜')
    expect(places.POI009.people.level).toBe('여유')
    expect(places.POI083).toEqual({ people: null, commerce: null })   // 다른 장소 값을 엉뚱한 줄에 붙이지 않는다
  })
})

describe('화면: 지금 값', () => {
  const now = new Date('2026-12-16T22:40:00+09:00')   // 수요일 밤
  const text = (liveState: LiveState) => renderToString(createElement(Tonight, { liveState, now })).replaceAll('<!-- -->', '')
  const live: Live = { fetchedAt: '2026-12-16T13:35:00Z', source: '서울시 실시간 도시데이터', places: { POI009: { people: parsePeople(ppl), commerce: parseCommerce(cmr) } } }
  it('받으면 그 장소 줄에 서울시 시각과 값, 새벽 1시 예측', () => {
    const html = text({ state: 'ok', live })
    expect(html).toContain('지금 값(서울시 22:15) · 혼잡도 “여유” 약 13,000명 · 상권 “바쁜”(22:30 값) · 서울시 예측 새벽 1시 약 4,250명')
    expect(html).toContain('지금 값 없음')   // 받지 못한 다른 장소
    expect(html).not.toContain('오래됐어요')
  })
  it('못 받으면 숨기지 않고 «받지 못했어요», 지금 줄은 없다', () => {
    const html = text({ state: 'fail' })
    expect(html).toContain('지금 값을 받지 못했어요')
    expect(html).not.toContain('지금 값(서울시')
  })
  it('90분 넘은 값은 «오래됐어요», 예측은 사람 값 시각 뒤 첫 01:00만', () => {
    expect(isStale('2026-12-16 21:00', now)).toBe(true)
    expect(isStale('2026-12-16 21:15', now)).toBe(false)
    expect(forecastAtOne({ level: null, min: 1, max: 1, time: '2026-12-17 01:30', forecast: [{ time: '2026-12-17 01:00', level: null, min: 1, max: 1 }] })).toBeNull()
  })
  it('상권 값이 90분 넘게 늦으면 «바쁜»을 지금처럼 쓰지 않는다', () => {
    const old = { ...live, places: { POI009: { people: parsePeople(ppl), commerce: { level: '바쁜', time: '2026-12-16 20:30' } } } }
    const html = text({ state: 'ok', live: old })
    expect(html).toContain('약 13,000명 · 상권 값이 늦어요')
    expect(html).not.toContain('13,000명 · 상권 “바쁜”')
  })
  it('사람 값이 없으면: 상권 단계도 없으면 «지금 값 없음», 상권이 늦으면 «늦어요»', () => {
    const only = (commerce: { level: string | null; time: string | null }) => text({ state: 'ok', live: { ...live, places: { POI009: { people: null, commerce } } } })
    expect(only({ level: null, time: null })).not.toContain('상권 값이 늦어요')
    expect(only({ level: '바쁜', time: '2026-12-16 20:00' })).toContain('지금 값 없음 · 상권 값이 늦어요')
    expect(only({ level: '바쁜', time: '2026-12-16 22:30' })).toContain('지금 값(서울시 22:30) · 상권 “바쁜”')
  })
  it('오늘 요일을 볼 때만, 받았을 때만 지금 줄', () => {
    expect(showLive({ state: 'ok', live }, 3, 3)).toBe(true)
    expect(showLive({ state: 'ok', live }, 6, 3)).toBe(false)
    expect(showLive({ state: 'fail' }, 3, 3)).toBe(false)
    expect(isStale('깨진 시각', now)).toBe(true)
  })
  it('모양이 틀린 응답은 버린다', () => {
    expect(parseLive({ error: 'no-key' })).toBeNull()
    expect(parseLive(null)).toBeNull()
  })
})

const call = async (url: string, method = 'GET') => {
  const out = { statusCode: 0, headers: {} as Record<string, string>, body: '' }
  const res = { set statusCode(v: number) { out.statusCode = v }, get statusCode() { return out.statusCode }, setHeader: (k: string, v: string) => { out.headers[k] = v }, end: (b: string) => { out.body = b } }
  await handler({ url, method } as never, res as never)
  return out
}
function checkError(body: string, code: string) {
  expect(JSON.parse(body)).toEqual({ api: 'golmok/v1', error: { code, message: expect.stringMatching(/[가-힣]/) } })
  expect(parseLive(JSON.parse(body))).toBeNull()
}
describe('서버: 요청 막기', () => {
  it('물음표 붙은 주소는 400(캐시 우회 막기), 키가 없으면 503에 캐시 안 함', async () => {
    const old = process.env.SEOUL_API_KEY
    delete process.env.SEOUL_API_KEY
    expect((await call('/api/now?x=1')).statusCode).toBe(400)
    const r = await call('/api/now')
    expect([r.statusCode, r.headers['Cache-Control'], JSON.parse(r.body).error.message]).toEqual([503, 'no-store', '서울시 자료를 받을 준비가 되지 않았어요.'])
    checkError(r.body, 'upstream')
    if (old !== undefined) process.env.SEOUL_API_KEY = old
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  it('24곳 모두 실패면 502·캐시 안 함, 30초 안에는 서울시를 다시 부르지 않는다. 받으면 60초 기억', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T13:00:00Z'))
    process.env.SEOUL_API_KEY = 'test'
    let calls = 0
    vi.stubGlobal('fetch', async () => { calls++; throw new Error('down') })
    const a = await call('/api/now')
    checkError(a.body, 'upstream')
    expect(a.headers['Access-Control-Allow-Origin']).toBe('*')
    expect([a.statusCode, a.headers['Cache-Control']]).toEqual([502, 'no-store'])
    expect(calls).toBe(49)   // 24곳×(인구·상권) + 날씨 한 곳
    const again = await call('/api/now')   // 기억에서 꺼낸 실패도 502·캐시 안 함
    expect([again.statusCode, again.headers['Cache-Control']]).toEqual([502, 'no-store'])
    expect(calls).toBe(49)
    vi.setSystemTime(new Date('2026-12-16T13:00:31Z'))
    const code = (u: string) => u.match(/POI\d+/)![0]
    vi.stubGlobal('fetch', async (u: string) => { calls++; const c = code(u)
      return { ok: true, text: async () => JSON.stringify(u.includes('citydata_ppltn')
        ? { 'SeoulRtd.citydata_ppltn': [{ AREA_CD: c, AREA_CONGEST_LVL: '여유', AREA_PPLTN_MIN: '1', AREA_PPLTN_MAX: '3', PPLTN_TIME: '2026-12-16 21:55' }] }
        : { AREA_CD: c, LIVE_CMRCL_STTS: { AREA_CMRCL_LVL: '보통', CMRCL_TIME: '20261216 2150' } }) } })
    const b = await call('/api/now')
    expect([b.statusCode, b.headers['Cache-Control']]).toEqual([200, 'public, s-maxage=300, stale-while-revalidate=600'])
    expect(b.headers['Access-Control-Allow-Origin']).toBe('*')
    expect(b.headers['Content-Type']).toBe('application/json; charset=utf-8')
    expect(JSON.parse(b.body)).toMatchObject({
      api: 'golmok/v1', kind: 'now', source: '서울시 실시간 도시데이터',
      rule: '채점 기준 v1', limit: expect.stringMatching(/방문객/),
    })
    expect((await call('/api/now?place=POI000')).statusCode).toBe(400)
    const single = await call('/api/now?place=POI009')
    expect(JSON.parse(single.body)).toMatchObject({ place: 'POI009', alert: false,
      threshold: data.meta.thresholds[1], score: { verdict: null, message: expect.any(String) } })
    expect(parseLive(JSON.parse(b.body))).not.toBeNull()
    expect(Object.values(JSON.parse(b.body).places).filter((p: any) => p.people && p.commerce)).toHaveLength(24)
    expect(calls).toBe(98)
    await call('/api/now')
    expect(calls).toBe(98)
    vi.setSystemTime(new Date('2026-12-16T13:05:00Z'))   // 받은 뒤 4분 넘게: 아직 기억(300초)
    await call('/api/now')
    expect(calls).toBe(98)
    vi.setSystemTime(new Date('2026-12-16T13:05:32Z'))
    await call('/api/now')
    expect(calls).toBe(147)
    delete process.env.SEOUL_API_KEY
  })
  it('GET·정확한 경로만: OPTIONS·HEAD는 405, /api/now/·/api/now.mjs는 404(캐시 건너뛰기 막기), 서울시는 안 부름', async () => {
    process.env.SEOUL_API_KEY = 'test'
    let calls = 0
    vi.stubGlobal('fetch', async () => { calls++; throw new Error('should not be called') })
    for (const m of ['OPTIONS', 'HEAD', 'POST']) {
      const r = await call('/api/now', m)
      checkError(r.body, 'method')
      expect([r.statusCode, r.headers['Cache-Control'], r.headers.Allow]).toEqual([405, 'no-store', 'GET'])
    }
    for (const u of ['/api/now/', '/api/now.mjs', '/api/nowx']) expect((await call(u)).statusCode).toBe(404)
    expect(calls).toBe(0)
    delete process.env.SEOUL_API_KEY
  })
  it('받는 중에 온 요청은 서울시를 다시 부르지 않고 같은 결과를 기다린다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T15:00:00Z'))
    process.env.SEOUL_API_KEY = 'test'
    let calls = 0
    vi.stubGlobal('fetch', async () => { calls++; await new Promise(r => setTimeout(r, 5)); throw new Error('down') })
    const [a, b] = await Promise.all([call('/api/now'), call('/api/now')])
    expect([a.statusCode, b.statusCode]).toEqual([502, 502])
    expect(calls).toBe(49)
    delete process.env.SEOUL_API_KEY
  })
})

describe('서버: 서울시 값은 정해진 꼴만', () => {
  it('정해진 단계·시각 꼴이 아니면 null, 숫자는 0~500만 안에서만', () => {
    const bad = { 'SeoulRtd.citydata_ppltn': [{ AREA_CD: 'POI009', AREA_CONGEST_LVL: '<b>지금 오세요</b>', AREA_PPLTN_MIN: '-5', AREA_PPLTN_MAX: '1e12', PPLTN_TIME: 'javascript:1',
      FCST_PPLTN: [{ FCST_TIME: '2026-12-17 01:00', FCST_CONGEST_LVL: '광고', FCST_PPLTN_MIN: '10', FCST_PPLTN_MAX: '20' }] }] }
    const p = parsePeople(bad, 'POI009')
    expect([p.level, p.min, p.max, p.time, p.forecast[0].level, p.forecast[0].min]).toEqual([null, null, null, null, null, 10])
    expect(parseCommerce({ AREA_CD: 'POI009', LIVE_CMRCL_STTS: { AREA_CMRCL_LVL: '대박', CMRCL_TIME: '20261216 2230' } }, 'POI009')!.level).toBeNull()
    expect(parsePeople(ppl, 'POI009')!.level).toBe('여유')
  })
  it('20만 바이트 넘는 응답은 버린다', async () => {
    // 올바른 JSON이어도 상한을 넘으면 버린다(바이트로 잼: 한글 한 글자는 3바이트)
    const big = JSON.stringify({ ...ppl, pad: '가'.repeat(Math.ceil(MAX_BYTES / 3)) })
    expect(big.length).toBeLessThan(MAX_BYTES)
    vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => big }))
    const places = await collect('k')
    expect(places.POI009).toEqual({ people: null, commerce: null })
    // content-length가 상한을 넘으면 본문을 읽지도 않는다
    let read = 0
    vi.stubGlobal('fetch', async () => ({ ok: true, headers: { get: () => String(MAX_BYTES + 1) }, text: async () => { read++; return JSON.stringify(ppl) } }))
    expect((await collect('k')).POI009.people).toBeNull()
    expect(read).toBe(0)
    // 상한 안이면 받는다(같은 꼴의 정상 응답)
    vi.stubGlobal('fetch', async () => ({ ok: true, headers: { get: () => null }, text: async () => JSON.stringify(ppl) }))
    expect((await collect('k')).POI009.people.level).toBe('여유')
  })
})

const wx = { CITYDATA: { AREA_CD: 'POI009', WEATHER_STTS: [{ WEATHER_TIME: '2026-12-16 23:40', TEMP: '5.1', PRECPT_TYPE: '비', PCP_MSG: '약한 비가 내리고 있어요.',
  FCST24HOURS: [{ FCST_DT: '202612170000', RAIN_CHANCE: '60', PRECPT_TYPE: '비' }, { FCST_DT: '202612170200', RAIN_CHANCE: '70', PRECPT_TYPE: '비' },
    { FCST_DT: '202612170300', RAIN_CHANCE: '90', PRECPT_TYPE: '비' }] }] } }
describe('지금 날씨(서울시 기상 현황, 광화문·덕수궁 한 곳)', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('기온·강수 형태·예보만 받고, 안내 글은 받지 않는다', () => {
    const w = parseWeather(wx)
    expect(w).toEqual({ place: 'POI009', time: '2026-12-16 23:40', temp: 5.1, type: '비',
      forecast: [{ time: '2026-12-17 00:00', rain: 60, type: '비' }, { time: '2026-12-17 02:00', rain: 70, type: '비' }, { time: '2026-12-17 03:00', rain: 90, type: '비' }] })
    expect(JSON.stringify(w)).not.toContain('우산')
    expect(parseWeather({ CITYDATA: { ...wx.CITYDATA, AREA_CD: 'POI003' } })).toBeNull()   // 다른 장소 응답은 버림
  })
  it('정해진 꼴이 아니면 null(강수 형태 목록, 기온 -40~50, 확률 0~100 정수, 24개까지)', () => {
    const bad = { CITYDATA: { AREA_CD: 'POI009', WEATHER_STTS: [{ WEATHER_TIME: 'x', TEMP: '999', PRECPT_TYPE: '<b>대박</b>',
      FCST24HOURS: [...Array(30)].map(() => ({ FCST_DT: '202612170000', RAIN_CHANCE: '150', PRECPT_TYPE: '해일' })) }] } }
    const w = parseWeather(bad)
    expect([w.time, w.temp, w.type, w.forecast.length, w.forecast[0].rain, w.forecast[0].type]).toEqual([null, null, null, 24, null, null])
    expect(parseWeather({ CITYDATA: { AREA_CD: 'POI009', WEATHER_STTS: [{ TEMP: '-12.5', PRECPT_TYPE: '없음' }] } })).toMatchObject({ temp: -12.5, type: '없음' })
    const half = parseWeather({ CITYDATA: { AREA_CD: 'POI009', WEATHER_STTS: [{ FCST24HOURS: [{ FCST_DT: '202612170000', RAIN_CHANCE: '60.5' }] }] } })
    expect(half.forecast[0].rain).toBeNull()   // 확률은 정수만
  })
  it('한 곳만 부르고, 상한은 날씨 몫(40만 바이트)', async () => {
    const urls: string[] = []
    const fake = async (u: string, _ms: number, max: number) => { urls.push(u + ' ' + max); return wx }
    expect((await collectWeather('k', fake)).temp).toBe(5.1)
    expect(urls).toEqual([`http://openapi.seoul.go.kr:8088/k/json/citydata/1/5/POI009 ${WEATHER_MAX_BYTES}`])
    const near = JSON.stringify({ ...wx, pad: 'x'.repeat(300_000) })   // 실제 응답(약 17만 바이트)보다 크고 날씨 상한보다 작음
    vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => near }))
    expect((await collectWeather('k')).temp).toBe(5.1)
    vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => JSON.stringify({ ...wx, pad: 'x'.repeat(WEATHER_MAX_BYTES) }) }))
    expect(await collectWeather('k')).toBeNull()
    vi.stubGlobal('fetch', async () => { throw new Error('down') })
    expect(await collectWeather('k')).toBeNull()
  })
  it('화면 한 줄: 앞으로 3시간 안 가장 높은 비 올 확률, 오래됐거나 없으면 그대로 말함', () => {
    const now = new Date('2026-12-16T23:45:00+09:00')
    expect(weatherNow(parseWeather(wx), now)).toBe('지금 날씨(서울시 23:40, 광화문·덕수궁 기준) · 5.1°C · 비 · 앞으로 3시간 비 올 확률 최대 70%')
    expect(weatherNow({ ...parseWeather(wx), type: '없음', forecast: [] }, now)).toBe('지금 날씨(서울시 23:40, 광화문·덕수궁 기준) · 5.1°C · 비나 눈 없음')
    expect(weatherNow(parseWeather(wx), new Date('2026-12-17T01:20:00+09:00'))).toBe('지금 날씨 값이 오래됐어요(서울시 23:40).')
    expect(weatherNow(null, now)).toBe('지금 날씨를 받지 못했어요.')
    // 창은 지금부터: 00:30에 보면 00:00 예보(60%)는 빼고 02:00(70%)까지, 03:00(90%)은 3시간 넘어 뺌
    expect(weatherNow(parseWeather(wx), new Date('2026-12-17T00:00:00+09:00'))).toMatch(/최대 90%$/)   // 00:00(지금)은 빼고 03:00(끝)은 넣음
    const at = (h: string, rain: number | null) => ({ time: '2026-12-17 ' + h, rain, type: '비' })
    const w2 = { ...parseWeather(wx), forecast: [at('00:00', 99), at('01:00', 10), at('03:00', 20), at('03:01', 88)] }
    expect(weatherNow(w2, new Date('2026-12-17T00:00:00+09:00'))).toMatch(/최대 20%$/)   // 시작(00:00)은 빼고 끝(03:00)은 넣고 03:01은 뺌
    expect(weatherNow({ ...w2, forecast: [at('01:00', null)] }, new Date('2026-12-17T00:00:00+09:00'))).not.toContain('확률')   // 빈 확률로 «최대 0%» 만들지 않음
  })
  it('날씨만 받고 인구·상권이 모두 실패하면 502(날씨가 ok를 만들지 않음)', async () => {
    process.env.SEOUL_API_KEY = 'test2'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T13:00:00Z'))   // 앞 시험의 기억(memo)이 끝난 뒤
    vi.stubGlobal('fetch', async (u: string) => {
      if (!u.includes('/citydata/')) throw new Error('down')
      return { ok: true, text: async () => JSON.stringify(wx) }
    })
    const r = await call('/api/now')
    expect(r.statusCode).toBe(502)
    vi.useRealTimers()
    delete process.env.SEOUL_API_KEY
  })
  it('오늘 요일 화면에만 날씨 줄, 못 받으면 날씨 줄도 없음', () => {
    const now = new Date('2026-12-16T23:45:00+09:00')
    const live: Live = { fetchedAt: '2026-12-16T14:45:00Z', source: '서울시 실시간 도시데이터', places: {}, weather: parseWeather(wx) }
    const html = renderToString(createElement(Tonight, { liveState: { state: 'ok', live }, now })).replaceAll('<!-- -->', '')
    expect(html).toContain('지금 날씨(서울시 23:40, 광화문·덕수궁 기준) · 5.1°C · 비')
    expect(renderToString(createElement(Tonight, { liveState: { state: 'fail' }, now }))).not.toContain('지금 날씨')
    expect(parseLive({ fetchedAt: 'x', places: {}, weather: 'bad' })!.weather).toBeNull()
  })
})
