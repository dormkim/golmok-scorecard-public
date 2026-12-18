import { describe, expect, it } from 'vitest'
// @ts-expect-error — 시험은 node에서 돈다
import { readFileSync } from 'node:fs'
import data from './data/scorecard.json'
import { docent, type DocentPlace } from './docent'
import { verdictText } from './verdict'
import { catalogJson, HEAD_MARK, LIMIT_LINE, SITE, headTags, jsonLd, latestNight, llmsTxt, nightsJson, todayMd, type AeoData } from './aeo'

const d = data as unknown as AeoData
const md = todayMd(d), llms = llmsTxt(d)
const CAUSE = /덕분|때문|효과|1위|1등|순위|가장 잘한/

describe('AI 검색용 글(today.md·llms.txt·head)', () => {
  it('곳마다 줄의 판정 글은 화면과 같은 verdictText로 나온다(손으로 적은 횟수 없음)', () => {
    const date = latestNight(d)
    for (const p of d.places) {
      const n = p.nights.find(n => n.date === date)
      if (!n) continue
      const line = md.split('\n').find(l => l.startsWith('- ' + p.name + ' — '))
      expect(line).toBeDefined()
      expect(line).toContain(verdictText(n.metrics.population, '사람', d.meta.labels))
      expect(line).toContain(verdictText(n.metrics.payment, '결제', d.meta.labels))
    }
  })
  it('today.md 해설 문장은 화면 docent()와 같다', () => {
    const lines = docent(data.places as unknown as DocentPlace[], latestNight(d))
    expect(lines.length).toBeGreaterThan(0)
    const body = md.split('\n')
    expect(body.slice(2, 2 + lines.length)).toEqual(lines)
  })
  it('장소마다 한 줄, 자료에 있는 곳 수와 같다', () => {
    const date = latestNight(d)
    const n = d.places.filter(p => p.nights.some(x => x.date === date)).length
    expect(md.split('\n').filter(l => l.startsWith('- ') && l.includes(' — ')).length).toBe(n)
  })
  it('원인·순위 말이 없다', () => {
    for (const t of [md, llms, headTags(d)]) expect(t.match(CAUSE)?.[0] ?? null).toBeNull()
  })
  it('두 글 모두 출처·한계·기준 시각·앱 주소가 있다', () => {
    for (const t of [md, llms]) {
      expect(t).toContain(LIMIT_LINE)
      expect(t).toContain('출처: ' + d.meta.source)
      expect(t).toContain(d.meta.last)
      expect(t).toContain(SITE)
    }
    expect(llms).toContain(SITE + '/today.md')
  })
  it('head에 설명·og·JSON-LD가 있고 JSON-LD는 JSON으로 읽힌다', () => {
    const h = headTags(d)
    expect(h).toMatch(/<meta name="description" content="[^"]+">/)
    expect(h).toContain('property="og:title"')
    expect(h).toContain('property="og:description"')
    const ld = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])
    expect(ld).toEqual(jsonLd(d))
    expect(ld['@type']).toBe('Dataset')
    expect(ld.temporalCoverage).toBe(`${d.meta.first.slice(0, 10)}/${d.meta.last.slice(0, 10)}`)
    expect(ld.creator.name).toBe('고등어장조림')
    expect(h).not.toMatch(/@[\w.-]+\.\w+/) // 이메일 없음
  })
  it('index.html에 자리표가 있어 빌드 때 head가 채워진다', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8')
    expect(html).toContain(HEAD_MARK)
  })
  it('글에 « »를 쓰지 않는다(공용_교정 18)', () => {
    for (const t of [md, llms, headTags(d)]) expect(t.match(/[«»]/)?.[0] ?? null).toBeNull()
  })
})

describe('nights.json', () => {
  const j = JSON.parse(nightsJson(d))
  it('곳×밤 전부, 값은 scorecard.json 그대로', () => {
    const total = d.places.reduce((a, p) => a + p.nights.length, 0)
    expect(j.count).toBe(total)
    expect(j.rows.length).toBe(total)
    for (const r of j.rows) {
      const n = d.places.find(p => p.code === r.place)!.nights.find(x => x.date === r.night)!
      expect(r.people.status).toBe(n.metrics.population.status)
      expect(r.people.ratio).toBe(n.metrics.population.ratio ?? null)
      expect(r.payment.status).toBe(n.metrics.payment.status)
    }
  })
  it('출처·한계·기준을 함께 싣는다', () => {
    expect(j.api).toBe('golmok/v1')
    expect(j.kind).toBe('nights')
    expect(j.source).toBe(d.meta.source)
    expect(j.limit).toBe(LIMIT_LINE)
    expect(j.rule).toBe('채점 기준 v1')
  })
  it('llms.txt가 /api/nights을 가리킨다', () => { expect(llms).toContain(`${SITE}/api/nights`) })
})
it('시험 입력임을 밝힌다', () => { expect(llms).toContain('운영실 시험 입력 기록(확인 전)') })

it('기준선과 예측 차이는 원자료에서 온다', () => {
  const baseline = JSON.parse(catalogJson(data, 'baseline'))
  const forecast = JSON.parse(catalogJson(data, 'forecast'))
  for (const body of [baseline, forecast]) {
    expect(body.count).toBe(body.rows.length)
    expect(body.api).toBe('golmok/v1')
    expect(llms).toContain(SITE + '/api/' + body.kind)
  }
  const [median, samples] = data.allday.POI002[0]['00:00']
  expect(baseline.rows).toContainEqual({ place: 'POI002', weekday: 0, time: '00:00', median, samples })
  const p = data.places[0], n = p.nights[0], f = n.forecast[0]
  expect(forecast.rows[0]).toMatchObject({place:p.code, night:n.date, city:f.city, actual:f.actual,
    difference:f.actual == null || f.city == null ? null : f.actual - f.city})
})
