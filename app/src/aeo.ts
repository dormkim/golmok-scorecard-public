/**
 * AI 검색·답변 엔진용 글(12/18, feat/aeo-1218). 자바스크립트 없이 읽히는 글을 빌드 때 만든다.
 * - headTags: index.html head의 설명·og·JSON-LD(schema.org Dataset)
 * - todayMd: dist/today.md, llmsTxt: dist/llms.txt
 * 해설 문장은 화면과 같은 docent()로 만든다. 숫자는 자료(scorecard.json)에서만 센다. 원인·순위는 말하지 않는다. 장소는 가나다순.
 */
import { verdictText } from './verdict'
import { docent, nightDay, type DocentPlace } from './docent'

/** app/index.html head 안 자리표. vite.config.ts가 이 줄을 headTags()로 바꾼다. */
export const HEAD_MARK = '<!-- aeo-head: 빌드 때 app/src/aeo.ts headTags()로 설명·og·JSON-LD를 넣는다 -->'
export const SITE = 'https://golmok-scorecard.vercel.app'
export const TEAM = '고등어장조림'
export const LIMIT_LINE = '사람 수는 방문객 수와 같지 않고, 결제는 신한카드 내국인 건수라 매출액이 아님. 원인은 말하지 않음.'
export const METHOD_LINE = '밤 10시부터 새벽 1시까지 30분마다 본 사람 수와 카드 결제 건수를, 앞선 같은 요일 밤 값과 비교해 늘었는지·비슷한지·줄었는지 판정함. 다음 날 아침에 보여 줌.'

type Metric = { status: string; nights: number; count: number; ratio?: number | null; used?: number }
type Night = { date: string; label: string; metrics: { population: Metric; payment: Metric }; compared?: string[]; weather?: { wet: number; seen: number } | null }
type Place = { code: string; name: string; nights: Night[] }
export type AeoData = {
  meta: { first: string; last: string; source: string; labels: Record<string, string>; thresholds?: number[] }
  places: Place[]
}

/** 가장 최근 밤(화면 App.tsx의 latest와 같은 규칙: 첫 곳의 첫 밤, 자료는 최근 밤이 앞) */
export const latestNight = (d: AeoData) => d.places[0]?.nights[0]?.date ?? ''
const countPlaces = (d: AeoData) => d.places.length

export function description(d: AeoData) {
  const n = countPlaces(d)
  return `서울 ${n ? n + '곳 ' : ''}골목의 밤(10시~새벽 1시) 사람 수와 카드 결제 건수를 평소 같은 요일 밤과 비교해 다음 날 아침 보여 줍니다. 출처 서울시 실시간 도시데이터.`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function jsonLd(d: AeoData) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: '골목 성적표',
    description: description(d),
    url: SITE,
    temporalCoverage: `${d.meta.first.slice(0, 10)}/${d.meta.last.slice(0, 10)}`,
    spatialCoverage: { '@type': 'Place', name: '서울' },
    isBasedOn: { '@type': 'Dataset', name: d.meta.source, url: 'https://data.seoul.go.kr/' },
    creator: { '@type': 'Organization', name: TEAM },
  }
}

/** index.html head에 넣을 줄들 */
export function headTags(d: AeoData) {
  const desc = esc(description(d))
  // JSON 안의 </script> 꼴이 태그를 닫지 못하게 < 를 <로
  const ld = JSON.stringify(jsonLd(d)).replace(/</g, '\\u003c')
  return [
    `<meta name="description" content="${desc}">`,
    `<meta property="og:title" content="골목 성적표">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${SITE}/">`,
    `<link rel="alternate" type="text/markdown" href="/today.md" title="가장 최근 밤 성적표(글)">`,
    `<script type="application/ld+json">${ld}</script>`,
  ].join('\n  ')
}

export function placeLines(d: AeoData, date: string) {
  return d.places
    .flatMap(p => { const n = p.nights.find(n => n.date === date); return n ? [{ p, n }] : [] })
    .sort((a, b) => a.p.name.localeCompare(b.p.name, 'ko'))
    .map(({ p, n }) => `- ${p.name} — ${verdictText(n.metrics.population, '사람', d.meta.labels)}, ${verdictText(n.metrics.payment, '결제', d.meta.labels)}, 비교한 같은 요일 밤 사람 ${n.metrics.population.nights}번·결제 ${n.metrics.payment.nights}번`)
}

export function todayMd(d: AeoData) {
  const date = latestNight(d)
  return [
    `# 골목 성적표 — ${nightDay(date)} 밤`,
    '',
    ...docent(d.places as DocentPlace[], date),
    '',
    '## 곳마다 (가나다순)',
    '',
    ...placeLines(d, date),
    '',
    '## 비교 방법',
    '',
    METHOD_LINE,
    '',
    '## 한계',
    '',
    LIMIT_LINE,
    '',
    '## 출처',
    '',
    `출처: ${d.meta.source}. 자료 기준 시각 ${d.meta.first}부터 ${d.meta.last}까지(서울 시각).`,
    '',
    `앱: ${SITE}`,
    '',
  ].join('\n')
}

export function llmsTxt(d: AeoData) {
  return [
    '# 골목 성적표',
    '',
    `> ${description(d)}`,
    '',
    `골목 성적표는 서울 ${countPlaces(d)}곳 골목의 밤(10시~새벽 1시)마다 사람 수와 카드 결제 건수가 평소 같은 요일 밤보다 늘었는지, 비슷한지, 줄었는지를 다음 날 아침 보여 주는 화면입니다. 만든 팀은 ${TEAM}입니다.`,
    '',
    '## 비교 방법',
    '',
    METHOD_LINE,
    '',
    '## 한계',
    '',
    LIMIT_LINE,
    '',
    '## 출처',
    '',
    `출처: ${d.meta.source}. 자료 기준 시각 ${d.meta.first}부터 ${d.meta.last}까지(서울 시각).`,
    '',
    '## 글',
    '',
    `- [가장 최근 밤 성적표](${SITE}/today.md): 지도 해설 문장과 곳마다 판정`,
    `- [운영실 시험 입력 기록(확인 전)](${SITE}/api/records)`,
    `- [장소·요일·30분별 추정 인구 가운데 값](${SITE}/api/baseline)`,
    `- [서울시 인구 예측과 관측값 차이](${SITE}/api/forecast)`,
    `- [평소보다 붐빔 알림](${SITE}/api/now?place=POI009) 장소 코드를 바꿔 30초마다 조회, 자료는 5분간 공유`,
    `- [골목×밤 판정 자료(JSON)](${SITE}/api/nights): 모은 밤 전부, 곳마다 사람 배수·판정·비교한 밤`,
    `- [지금 인구(JSON, 서울시 실시간)](${SITE}/api/now)`,
    `- [앱](${SITE}/)`,
    '',
  ].join('\n')
}

/** dist/nights.json: 골목×밤 판정 누적 자료(12/19). 자료를 받아 쓰는 곳(서울시·AI·기업 시험)이 그대로 읽는 꼴. 새 숫자를 만들지 않고 scorecard.json 값만 옮긴다. */
export function nightsJson(d: AeoData) {
  const rows = d.places.flatMap(p => p.nights.map(n => ({
    place: p.code, name: p.name, night: n.date,
    people: { status: n.metrics.population.status, ratio: n.metrics.population.ratio ?? null, slotsSeen: n.metrics.population.used ?? null, comparedNights: n.compared ?? [] },
    payment: { status: n.metrics.payment.status },
    wet: n.weather ? n.weather.wet > 0 : null,
  })))
  return JSON.stringify({
    api: 'golmok/v1', kind: 'nights',
    title: '골목 성적표 — 골목×밤 판정 자료',
    rule: '채점 기준 v1',
    method: METHOD_LINE,
    thresholds: d.meta.thresholds ?? null,
    limit: LIMIT_LINE,
    source: d.meta.source, from: d.meta.first, to: d.meta.last,
    count: rows.length,
    rows,
  }, null, 1)
}

type CatalogData = {
  meta: { source: string }
  allday: import('./tonight').Allday
  places: { code: string; nights: { date: string; forecast: {
    time: string; issue: string | null; city: number | null; actual: number | null
  }[] }[] }[]
}

export function catalogJson(data: CatalogData, kind: 'baseline' | 'forecast') {
  const rows = kind === 'baseline'
    ? Object.entries(data.allday).flatMap(([place, days]) =>
      Object.entries(days).flatMap(([day, slots]) =>
        Object.entries(slots).map(([time, [median, samples]]) =>
          ({ place, weekday: Number(day), time, median, samples }))))
    : data.places.flatMap(({code, nights}) => nights.flatMap(({date, forecast}) =>
      forecast.map(({time, issue, city, actual}) => ({
        place: code, night: date, time, issue, city, actual,
        difference: actual == null || city == null ? null : actual - city,
      }))))
  return JSON.stringify({
    api: 'golmok/v1', kind, source: data.meta.source, rule: '채점 기준 v1',
    limit: '사람 수는 서울시 추정 인구예요. 방문객 수나 변화의 원인을 뜻하지 않아요.',
    count: rows.length, rows,
  })
}
