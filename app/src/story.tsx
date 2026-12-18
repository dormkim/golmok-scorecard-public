import type { ReactNode } from 'react'
/**
 * 첫 화면 맨 위 이야기(12/18 팀 "들어와서 보는 사이트도 싹 갈아엎기", 멘토용 장표 docs/본선/멘토링_장표.html과 같은 내용).
 * 세 주체(서울시·상인회·금융)가 각자 반쪽만 가졌고, 가운데 빈 고리("해 본 일 × 그 밤 결과")를 골목 성적표가 잇는다.
 * 지금 되는 것·계획·제안을 꼬리표로 가른다. 숫자를 새로 만들지 않고, 원인(덕분·때문)은 말하지 않는다.
 * 가운데가 "없다"고 하지 않는다: 공개 서식·시스템을 "찾지 못함"(조사_현장정보_수집경로_1218 기준).
 */
export type Tag = '구현' | '계획' | '제안'

export const STORY_TITLE = '세 주체는 각자 반쪽만 가졌습니다. 가운데 빈 고리를 우리가 이으려 합니다'
export const STORY_GAP = '빈 고리: “무엇을 해 봤나”와 “그 밤 결과”가 한 줄에 없어요. 이걸 남기는 공개 서식·시스템은 찾지 못함'

export const PARTIES = [
  { key: 'city', who: '서울시·자치구', role: '정책 고객', has: '실시간 사람·결제 공공데이터, 예산, 행사를 여는 권한',
    hard: '달빛야장 현장조사도 두 달짜리 용역 · 해 본 일을 날짜·골목별로 이어 받는 공개 서식은 찾지 못함 · 성과평가 틀은 아직 만드는 중(1월 구에 공유 예정)',
    with: [{ v: '같은 기준의 다음 날 성적표를 줌', tag: '구현' as Tag }, { v: '시범을 받음', tag: '계획' as Tag }] },
  { key: 'shop', who: '상인회', role: '현장 · 기록을 주는 쪽', has: '해 본 일과 손님 반응을 가장 먼저 앎',
    hard: '기록이 머릿속·한글 보고서에 흩어짐 · 소상공인 대출의 약 90%가 담보·보증대출 · 금융위원회는 그 까닭으로 대표자 금융이력 중심 평가를 꼽음(2026.4) · 중기부 계획서 “방문 고객수 증가율” 칸은 세는 법이 정해져 있지 않음',
    with: [{ v: '성적표를 무료로 줌', tag: '구현' as Tag }, { v: '카톡 한 줄 기록을 받음', tag: '구현' as Tag }] },
  { key: 'bank', who: '기업·금융', role: '공간 가진 기업 · 은행·상호금융·카드', has: '상인에게 줄 돈 · 금융위원회가 매출·상권으로 보는 소상공인 신용평가(SCB) 은행권 시범을 발표(2026.4, 하반기 시작)',
    hard: '평가는 대표자 금융이력 중심(2026.4 금융위원회 설명) · 영업시간·행사 같은 골목 현장 기록이 평가 항목에 든 근거는 찾지 못함 · 쓰려면 상인 동의와 신용정보 규정이 먼저',
    with: [{ v: '상인 동의로 골목 기록을 상인 자신의 대출 심사 보조 자료로 · 이용료', tag: '제안' as Tag }] },
]

type Step = { n: string; t: string; d?: string; tag?: Tag; parts?: { k: string; v: string; tag: Tag }[] }
export const STEPS: Step[] = [
  { n: '① 파고든다', t: '카톡 한 줄 “딸깍”', d: '달빛야장 현장조사(두 달짜리 용역)를 기다리지 않고, 새 앱 없이 사장님 말 그대로 받고 AI가 칸으로 정리', tag: '구현' },
  // 살(성적표)과 뼈(현장 기록 쌓기) 둘 다 구현(12/19 카톡 채널 연결). 지금 쌓인 기록은 시험 입력.
  { n: '② 살을 주고 뼈를 취한다', t: '성적표는 무료로, 데이터는 쌓는다', parts: [
    { k: '살 · 내어줌', v: '다음 날 아침 성적표, 상인·시민 무료', tag: '구현' },
    { k: '뼈 · 취함', v: '해 본 일 × 그 밤 결과가 쌓인 골목 현장 데이터', tag: '구현' }] },
  { n: '③ 금융까지 잇는다', t: '쌓인 기록이 상인의 대출 자료로', d: '금융위원회가 매출·상권으로 보는 소상공인 신용평가 은행권 시범을 발표 · 상인 동의와 신용정보 규정 확인이 먼저', tag: '제안' },
]

export const STORY_END = '서울시는 더 잘 고르고, 상인은 해 본 일의 성적과 대출에 보탤 자료를 얻고, 골목에서 쌓인 기록이 골목으로 돌아가는 지역상생을 노려요.'

const TAG_CLASS: Record<Tag, string> = { '구현': 'chip-now', '계획': 'chip-plan', '제안': 'chip-wait' }
export function TagChip({ tag }: { tag: Tag }) { return <span className={'chip ' + TAG_CLASS[tag]}>{tag}</span> }

/** 120도 간격 원 셋과 가운데 한 점. 글자 크기는 16 이상(화면 점검 규칙) */
function Circles() {
  return <svg className="story-svg" viewBox="0 0 700 690" role="img" aria-label="서울시·자치구, 상인회, 기업·금융 세 원이 겹치고 가운데에 골목 성적표가 있는 그림">
    <circle cx="350" cy="210" r="190" className="c-city"/>
    <circle cx="207" cy="457" r="190" className="c-shop"/>
    <circle cx="493" cy="457" r="190" className="c-bank"/>
    <text x="350" y="110" className="sv-name n-city">서울시·자치구</text>
    <text x="350" y="144" className="sv-sub">숫자·예산을 가짐</text>
    <text x="140" y="540" className="sv-name n-shop">상인회</text>
    <text x="140" y="574" className="sv-sub">현장을 가짐</text>
    <text x="560" y="540" className="sv-name n-bank">기업·금융</text>
    <text x="560" y="574" className="sv-sub">돈·공간을 가짐</text>
    <text x="232" y="312" className="sv-pair">지원금</text><text x="232" y="340" className="sv-pair">↔ 보고서</text>
    <text x="468" y="312" className="sv-pair">정책</text><text x="468" y="340" className="sv-pair">자금</text>
    <text x="350" y="490" className="sv-pair">대출</text><text x="350" y="518" className="sv-pair">카드 가맹</text>
    <circle cx="350" cy="375" r="80" className="c-core"/>
    <text x="350" y="384" className="sv-core">골목 성적표</text>
  </svg>
}

/** 12/18 밤 조직 토의(조직_사이트_전략·디자인_1218): 첫 화면은 성적표 → 세 주체 카드 → 지도·목록 → 이 이야기 순서.
 * 이야기는 맨 아래 “왜 우리가”로 내리고, 증거 문장은 지도 해설과 겹치므로 기본으로 넣지 않는다. lines·go를 주면 증거 칸을 그린다 */
export function Story({ lines = [], cta, go, late = false }: { lines?: string[]; cta?: string; go?: () => void; late?: boolean }) {
  return <section className="story" aria-labelledby="story-title">
    <h2 id="story-title" className="story-title">{STORY_TITLE.split('. ').map((t, i, all) => <span key={t} className="story-line">{t}{i < all.length - 1 ? '.' : ''}</span>)}</h2>
    {(lines.length > 0 || late) && <div className="story-proof">
      {late && <p className="story-late">전날 밤 자료가 아직 안 들어왔어요. 아래 문장은 가장 최근에 받은 밤이에요.</p>}
      {lines.map(l => <p key={l} className="story-sentence">{l}</p>)}
      {go && cta && <button className="btn btn-main story-go" onClick={go}>{cta}</button>}
    </div>}
    <div className="story-map">
      <Circles/>
      <details className="parties-more"><summary>세 주체의 장점·어려움·우리와 주고받는 것</summary><ul className="parties">{PARTIES.map(p => <li key={p.key} className={'party p-' + p.key}>
        <p className="party-who">{p.who} <span className="party-role">{p.role}</span></p>
        <dl><dt className="dt-has">장점</dt><dd>{p.has}</dd><dt className="dt-hard">어려움</dt><dd>{p.hard}</dd>
          <dt className="dt-with">우리와</dt><dd>{p.with.map((w, i) => <span key={w.v} className="with-part">{i > 0 && ' → '}{w.v} <TagChip tag={w.tag}/></span>)}</dd></dl></li>)}</ul></details>
    </div>
    <p className="story-gap">{STORY_GAP}</p>
    <ol className="steps">{STEPS.map(s => <li key={s.n} className="step"><p className="step-n">{s.n}</p>
      <p className="step-t">{s.t}{s.tag && <> <TagChip tag={s.tag}/></>}</p>{s.d && <p className="step-d">{s.d}</p>}
      {s.parts && <ul className="step-parts">{s.parts.map(x => <li key={x.k}><b>{x.k}</b> {x.v} <TagChip tag={x.tag}/></li>)}</ul>}</li>)}</ol>
    <p className="story-end">{STORY_END}</p>
    <p className="note">그림의 겹친 곳은 지금도 오가는 것의 예예요. “계획”은 상인회와 만나기 전 설계, 금융은 아직 가설이에요. 사람 수는 서울시 추정 인구, 결제는 한 카드사 건수예요.</p>
  </section>
}

/** 12/18 밤 팀: “서울시는 공공의 목적, 상인회는 더 장사를 잘하게, 기업들은 매출의 구조를 잡을 수 있게.”
 * 같은 밤 자료를 세 주체에게 각자 쓸모로 보인다. 숫자는 넣지 않는다(계산 값은 아래 지도·목록에). 결제는 건수, 매출액이라고 하지 않는다 */
export const AUDIENCE_TITLE = '같은 밤 성적표, 세 곳에 다른 쓸모'
export type Aud = { key: string; who: string; aim: string; say: string; tags: { v: string; tag: Tag }[] }
export const AUDIENCES: Aud[] = [
  { key: 'city', who: '서울시·자치구', aim: '공공의 목적',
    say: '행사 다음 날 아침, 골목별 성적을 같은 기준(평소 같은 요일 밤)으로 받아 다음 행사와 예산을 정하는 근거로 쓸 수 있어요.',
    tags: [{ v: '골목별 다음 날 성적표', tag: '구현' }, { v: '시범', tag: '계획' }] },
  { key: 'shop', who: '상인회', aim: '장사를 더 잘하게',
    say: '해 본 일의 성적을 다음 날 무료로 받고, 사람은 왔는데 결제가 따라오지 않은 밤을 찾아 영업 시간·안내를 바꿔 볼 곳을 고를 수 있어요.',
    tags: [{ v: '무료 성적표', tag: '구현' }, { v: '카톡 한 줄 기록', tag: '구현' }] },
  { key: 'biz', who: '기업·금융', aim: '매출의 구조를 잡게 · 결제 흐름부터',
    say: '그 자리 밤의 카드 결제 건수 흐름(30분마다)을 평소와 비교해, 사람이 늘어난 밤과 결제가 늘어난 밤을 나눠 봅니다. 결제는 한 카드사 건수로, 매출액이 아니에요.',
    tags: [{ v: '30분 결제 흐름', tag: '구현' }, { v: '공간 기업에 팔기', tag: '제안' }, { v: '금융 자료로 쓰기', tag: '제안' }] },
]
export function Audience({ links }: { links: Record<string, ReactNode> }) {
  return <section className="panel audience" aria-labelledby="audience-title"><h2 id="audience-title">{AUDIENCE_TITLE}</h2>
    <ul className="aud-cards">{AUDIENCES.map(a => <li key={a.key} className={'aud aud-' + a.key}>
      <p className="aud-who">{a.who}</p><p className="aud-aim">{a.aim}</p><p className="aud-say">{a.say}</p>
      <p className="aud-tags">{a.tags.map(t => <span key={t.v} className="aud-tag">{t.v} <TagChip tag={t.tag}/></span>)}</p>
      <div className="aud-links">{links[a.key]}</div></li>)}</ul></section>
}
