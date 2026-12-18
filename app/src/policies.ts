// 이 골목과 닿는 서울시 제도: 정해진 규칙(장소 → 근거 카드)으로만 고른다. 숫자·이름은 근거 카드(docs/pitch/cards) 원문 그대로이고
// policies.test.ts가 카드의 출처 주소·발표일·숫자와 대조한다. «제도 덕에 늘었다»처럼 까닭으로 말하지 않는다.
// quotes: 문장 속 숫자를 받치는 카드 «## 원문» 구절(그대로 옮김). stage: 발표·검토·행정예고처럼 «아직 확정·시행이 아님»을 밝히는 낱말 — 문장에 꼭 있어야 한다.
export type Policy = {card: string; name: string; who: string; line: string; url: string; date: string; source: string; quotes: string[]; stage?: string[]}

export const POLICIES: Record<string, Policy> = {
  P05: {card: 'P05', name: '달빛상품권', who: '손님·상인',
    line: '서울시는 달빛상품권 100억 원어치를 서울페이+ 앱에서 10% 할인해 판매한다고 발표했어요. 달빛야장 6개 상권과 그 상권이 속한 행정동의 서울사랑상품권 가맹점에서 오후 5시부터 자정까지 쓰는 상품권이에요.',
    url: 'https://www.ajunews.com/view/20261019103717094', date: '2026-10-19', source: '아주경제',
    quotes: ['발행 규모는 100억원', '10% 할인 판매된다', '6개 상권', '오후 5시부터 자정까지'], stage: ['발표했어요']},
  P04: {card: 'P04', name: '달빛야장 성과 지원', who: '구청·상인회',
    line: '달빛야장 상권에는 최대 20억 원을 지원하고, 서울시는 운영 성과에 따라 최대 5억 원을 더 주는 방안을 검토한다고 했어요.',
    url: 'https://biz.heraldcorp.com/article/10812156', date: '2026-07-18', source: '헤럴드경제',
    quotes: ['최대 20억원을 지원', '최대 5억원의 인센티브'], stage: ['검토']},
  L10: {card: 'L10', name: '야장 도로점용 가이드라인안', who: '상인·구청',
    line: '서울시가 행정예고한 옥외영업장 도로점용 가이드라인안(확정 전)에는, 보도와 차도가 나뉜 길에서는 보행 폭을 원칙적으로 2m 이상, 구분이 없는 골목길에서는 차량과 보행자가 다닐 폭을 최소 4m 이상 남기고, 주거지와 붙었거나 민원이 잦은 곳은 구청장이 점용을 제한할 수 있게 하는 내용이 들어 있어요.',
    url: 'https://www.yna.co.kr/view/AKR20260905023000004', date: '2026-09-06', source: '연합뉴스',
    quotes: ['원칙적으로 2m 이상', '최소 4m 이상'], stage: ['행정예고', '확정 전']},
  P11: {card: 'P11', name: '반딧불이버스(심야)', who: '손님',
    line: '서울시는 심야 반딧불이버스를 운행한다고 했어요. 강남역 기준 밤 11시 20분 첫차, 새벽 2시 10분 막차 출발로 하루 8회이고, 반포한강공원·서울역·명동·DDP·광화문 등을 거쳐 홍대입구역에서 돌아와요.',
    url: 'https://www.yna.co.kr/view/AKR20261126047500004', date: '2026-11-26', source: '연합뉴스',
    quotes: ['오후 11시 20분', '오전 2시 10분', '하루 8회'], stage: ['운행한다고']},
  P06: {card: 'P06', name: '더 오래 머무르는 밤', who: '구청',
    line: '“서울시는 DDP·남산·광화문·한강을 4대 야간 랜드마크로 집중 육성하고, 각 공간의 매력을 살린 콘텐츠를 통해 방문객의 체류시간을 늘려 주변 상권까지 활력을 확산한다.”',
    url: 'https://mediahub.seoul.go.kr/archives/2019126', date: '2026-08-20', source: '서울시 미디어허브',
    quotes: ['4대 야간 랜드마크']},
  P07: {card: 'P07', name: '축제 손님을 골목으로', who: '구청·상인회',
    line: '서울시는 경기와 축제를 즐긴 시민·관광객의 발길을 근처 시장과 골목상권으로 잇겠다고 했어요.',
    url: 'https://mediahub.seoul.go.kr/archives/2019126', date: '2026-08-20', source: '서울시 미디어허브', quotes: []},
}

// 달빛야장 첫 6곳(P03) 가운데 우리 장소와 겹치는 곳: P03 카드 «건대입구역, 사당역, 가로수길, 창동».
export const MOONLIGHT: Record<string, string> = {
  POI015: '건대 맛의거리', POI029: '사당1동 먹자골목·사당오락 달빛야장', POI059: '신사 세로수길', POI079: '창동역 상점가',
}
// 반딧불이버스가 거치는 곳(P11 원문 정류 이름).
export const FIREFLY: Record<string, string> = {
  POI095: '반포한강공원', POI003: '명동', POI083: 'DDP', POI088: '광화문', POI007: '홍대입구역',
}
// 더 오래 머무르는 밤의 랜드마크(P06: DDP·남산·광화문·한강).
export const LANDMARK = ['POI083', 'POI091', 'POI088', 'POI009', 'POI093', 'POI095', 'POI105']

export type PolicyHit = {policy: Policy; why: string}
export function policiesFor(code: string): PolicyHit[] {
  const hits: PolicyHit[] = []
  const yard = MOONLIGHT[code]
  if (yard) {
    const why = `이 동네 달빛야장: ${yard}(서울시 첫 6곳 중 ${yard.includes('·') ? '둘' : '하나'})`
    hits.push({policy: POLICIES.P05, why}, {policy: POLICIES.P04, why}, {policy: POLICIES.L10, why})
  }
  if (FIREFLY[code]) hits.push({policy: POLICIES.P11, why: `반딧불이버스가 거치는 곳(${FIREFLY[code]})`})
  if (LANDMARK.includes(code)) hits.push({policy: POLICIES.P06, why: '서울시가 꼽은 랜드마크(DDP·남산·광화문·한강) 가운데 한 곳'})
  return hits
}
