/**
 * 이 성적표의 구조(12/18): 중기부 지원사업 계획서의 목표 칸과 골목 성적표 칸을 나란히 놓는다. 보기 전용.
 * 우리 값은 서식 칸과 뜻이 같지 않아 “가까운 값”으로 보인다(12/18 비서실). 숫자를 새로 만들지 않는다. 아래 값은 scorecard.json에서 센 곳 수·밤 수·판정 수뿐이다.
 * 원인(덕분·때문)과 줄 세우기(순위)는 말하지 않는다.
 */
type Metric = { status: string }
type StructureNight = { date: string; metrics: { population: Metric; payment: Metric } }
export type StructurePlace = { code: string; nights: StructureNight[] }

export const STRUCTURE_TITLE = '지원사업 목표 칸은 세는 법을 정하지 않았고, 그 옆에 같은 방법으로 계산한 값을 둡니다'
export const STRUCTURE_LEAD = '중기부 2026년도 지원사업 공고의 사업계획서는 “시장 전체 방문 고객수 증가율 : 00%”를 목표로 적게 하지만 세는 법은 정하지 않았습니다. 우리 값은 그 칸에 가장 가까운 공개 자료이고, 세는 법을 함께 적습니다.'
export const STRUCTURE_SOURCE = '서식: 중기부 2026년도 전통시장 및 상점가 활성화 지원사업 공고의 사업계획서 서식 · 비교 방법: 앞선 같은 요일 밤과 비교(이 사이트 기준)'
export const READY = '구현'
export const PILOT = '시범에서 모을 칸'
export const PILOT_EMPTY = '아직 없음 · 시범에서 모으려 함'

export type StructureRow = { form: string; ours: string; ready: boolean; value: string | null }

const JUDGED = ['오름', '비슷', '내림']

/** scorecard.json에서 센 값: 곳 수, 쌓인 밤 수, 사람·결제 판정(오름·비슷·내림)이 난 장소·밤 수와 그런 곳 수 */
export function structureCounts(places: StructurePlace[]) {
  const nights = new Set(places.flatMap(p => p.nights.map(n => n.date))).size
  const tally = (key: 'population' | 'payment') => {
    const judged = places.map(p => p.nights.filter(n => JUDGED.includes(n.metrics[key].status)).length)
    return { places: judged.filter(c => c > 0).length, judged: judged.reduce((a, b) => a + b, 0) }
  }
  return { places: places.length, nights, population: tally('population'), payment: tally('payment') }
}

export function structureRows(places: StructurePlace[]): StructureRow[] {
  const c = structureCounts(places)
  return [
    { form: '시장 전체 방문 고객수 증가율 : 00%', ours: '그 일대 실시간 인구를 밤 10시~새벽 1시를 평소 같은 요일 밤과 비교 · 방문객 수와 같지 않음', ready: true,
      value: `${c.places}곳 · ${c.nights}밤 쌓임 · 사람 판정이 난 장소·밤 ${c.population.judged}번` },
    { form: '시장 전체 매출액 증가율 : 00%', ours: '카드 결제 건수(신한카드 내국인, 매출액 아님)를 같은 방법으로 비교', ready: true,
      value: `결제 판정이 난 곳 ${c.payment.places}곳 · 장소·밤 ${c.payment.judged}번` },
    { form: '“추진 간 어려웠던 점”, “그간 성과유지를 위한 노력”(지난 사업 서술)', ours: '상인회가 해 본 일 한 줄 + 그 밤 결과', ready: false, value: null },
    { form: '방문고객의 해당시장에 대한 만족도 : 00%', ours: '손님 후기·반응', ready: false, value: null },
  ]
}
