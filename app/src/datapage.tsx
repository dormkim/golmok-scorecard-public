import { useState } from 'react'
import data from './data/scorecard.json'
import { defaults, rejudge } from './rejudge'
import { SLOTS } from './tonight'
import sangkwon from './data/sangkwon.json'

const {meta, places} = data
const interval = Number(SLOTS[1].slice(-2)) - Number(SLOTS[0].slice(-2))
const minimumSlots = Math.ceil(SLOTS.length / 2)
const minimumNights = Math.ceil(defaults.limit / 2)
const stats = [
  ['nights','모은 밤','밤'], ['slots',interval+'분 칸','칸'], ['missing','빠진 칸','칸'],
  ['paymentDuplicates','걸러낸 결제 중복','건'], ['paymentUnchanged','갱신 안 된 결제','칸'], ['paymentLate','늦게 온 결제','건']
] as const
const choices = {up:[1.1,defaults.up,1.3,1.5], down:[0.7,defaults.down,0.9,0.95], limit:[1,2,defaults.limit]}
const labels = ['늘었음','비슷','줄었음','보류','비교할 밤 부족']
const icons = ['▲','•','▼','Ⅱ','–']
function group(status: string) {
  switch (status) {
    case '오름': return 0
    case '비슷': return 1
    case '내림': return 2
    case '비교할 밤 부족': return 4
    default: return 3
  }
}
function judge(settings: typeof defaults) {
  return places.map(p => p.nights.map(n => rejudge(n,p.nights,settings).metrics.population.status))
}
const original = judge(defaults)

type SKArea = {name: string; kind: string; m: number}
const SK = sangkwon as unknown as {quarters: string[]; places: Record<string, {areas: SKArea[]}>}
/** 서울시 자료의 빈칸: 우리가 자료를 모으다 찾은 것. 값은 심은 자료에서 센다. */
export function seoulGaps() {
  const all = Object.values(SK.places)
  const far = all.filter(p => !p.areas.some(a => a.m <= 500)).length
  const q = SK.quarters.at(-1) ?? ''
  return {far, total: all.length, lastQuarter: `${q.slice(0, 4)}년 ${q.slice(4)}분기`}
}

export function DataPage({initial = defaults}: {initial?: typeof defaults}) {
  const [settings,setSettings] = useState(initial)
  const rows = settings === defaults ? original : judge(settings)
  const counts = [0,0,0,0]
  let changed = 0
  rows.forEach((row,i) => row.forEach((status,j) => {
    counts[Math.min(group(status),3)]++
    if (status !== original[i][j]) changed++
  }))

  return <div className="data-page">
    <h1>자료와 채점 기준</h1>
    <section className="panel">
      <h2>자료가 쌓인 모습</h2>
      <p className="note">{meta.first} ~ {meta.last}</p>
      <div className="data-stats">{stats.map(([key,title,unit]) =>
        <div key={key}>{title}<strong><span data-stat={key}>{meta[key].toLocaleString('ko-KR')}</span>{unit}</strong>
          {key==='missing' && <small>(<span data-stat="missingPercent">{meta.missingPercent}</span>%)</small>}</div>)}</div>
      <p>서울 열린데이터광장 · <a href="https://data.seoul.go.kr/dataList/OA-21285/A/1/datasetView.do">서울시 실시간 도시데이터</a> · <a href="https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do">서울시 문화행사 정보</a></p>
      <section className="sources" id="sources"><h3>쓴 자료 전부</h3>
        <table><thead><tr><th scope="col">자료</th><th scope="col">어디서</th><th scope="col">어디에 썼나</th></tr></thead><tbody>
          <tr><th scope="row"><a href="https://data.seoul.go.kr/dataList/OA-21285/A/1/datasetView.do">서울시 실시간 도시데이터</a></th><td>서울 열린데이터광장 API</td><td>추정 인구·혼잡도·상권 현황·한 카드사 결제 건수·날씨, 30분마다 받아 쌓은 밤 기록과 채점</td></tr>
          <tr><th scope="row"><a href="https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do">서울시 문화행사 정보</a></th><td>서울 열린데이터광장 API</td><td>그 밤 근처 행사 표시(맥락)</td></tr>
          <tr><th scope="row"><a href="https://data.seoul.go.kr/">서울시 상권분석서비스</a></th><td>서울 열린데이터광장 API(추정매출·점포·상권영역)</td><td>근처 상권 밤 장사 비중·점포 수(분기)</td></tr>
          <tr><th scope="row"><a href="https://www.data.go.kr/data/15083033/fileData.do">소상공인시장진흥공단 상가(상권)정보</a></th><td>공공데이터포털 파일(2026년 9월 기준)</td><td>장소 300m 안 업소 수와 업종 구성</td></tr>
          <tr><th scope="row">서울시 발표·기사</th><td>내 손안에 서울, 연합뉴스, 아주경제, 헤럴드경제(링크는 각 화면)</td><td>정책 문장 인용만, 채점에는 쓰지 않음</td></tr>
          <tr><th scope="row">AI 읽기(Gemini)</th><td>Google Gemini API</td><td>규칙으로 못 읽은 입력 칸만 읽음, 자료가 아니라 도구</td></tr>
        </tbody></table>
        <p className="note">가게 이름, 개인 정보, 가게별 매출은 쓰지 않아요.</p>
      </section>
      <SeoulGaps/>
      <ServerMap/>
      <p>도시데이터를 받을 때마다 서울시 추정 인구, 혼잡도, 상권 현황, 한 카드사의 결제 건수와 인구 예측을 확인해요.</p>
      <h3>어떻게 쌓이나</h3>
      <p className="data-flow">{interval}분마다 받기 → 빠진 칸 확인과 중복 제거 → 장소마다 하룻밤 {SLOTS.length}칸 기록 → 평소와 비교해 판정</p>
      <h3>{places.length}곳 × {meta.nights}밤</h3>
      <p className="note">최근 밤부터 보여요. 칸을 누르면 그날의 장소 성적표가 열려요.</p>
      <div className="data-key">{labels.map((label,i) => <span key={label}><b className={'data-tone'+i}>{icons[i]}</b> {label}</span>)}</div>
      <div className="data-scroll"><div className="data-map" style={{gridTemplateColumns:`minmax(140px,1fr) repeat(${meta.nights},minmax(32px,1fr))`}}>
        <strong>장소</strong>{places[0].nights.map(n => <small key={n.date}>{n.date.slice(5).replace('-','/')}</small>)}
        {places.map((p,i) => <div className="data-row" key={p.code}>
          <strong>{p.name}</strong>
          {p.nights.map((n,j) => {
            const status = rows[i][j]
            const k = group(status)
            const title = [p.name,n.date,k===3 ? status : labels[k]].join(' · ')
            return <a key={n.date} data-status={status} className={'data-tone'+k} title={title} aria-label={title}
              href={'#/place/'+p.code+'?night='+n.date.replaceAll('-','')}>{icons[k]}</a>
          })}
        </div>)}
      </div></div>
    </section>
    <section className="panel">
      <h2>채점 기준 v1</h2>
      <p>앞선 같은 요일 밤을 최근 {defaults.limit}번까지 보고, 같은 시각의 가운데 값을 평소로 삼아요. {minimumNights}번 미만이면 “비교할 밤 부족”으로 표시해요.</p>
      <p>이 밤 {SLOTS.length}칸의 합을 평소 {SLOTS.length}칸의 합으로 나눠요. 양쪽에 값이 있는 칸만 쓰고 {minimumSlots}칸 미만이면 판단을 보류해요.</p>
      <p>평소보다 {Math.round((defaults.up-1)*100)}% 이상 많으면 늘었음, 약 {Math.round((1-defaults.down)*100)}% 이상 적으면 줄었음, 그 사이는 비슷으로 봐요.</p>
      <p>점수는 서울시 추정 인구로만 내요. {meta.limit} 결제 건수와 행사는 그날 상황을 살펴볼 때만 참고해요.</p>
      <h3>선택한 기준의 전체 판정</h3>
      <div className="data-counts">{counts.map((count,i) => <div key={i}>{labels[i]}<strong data-count={count}>{count}개</strong></div>)}</div>
      <p className="note">보류에는 비교할 밤이 부족한 경우도 포함해요.</p>
    </section>
    <section className="panel">
      <h2>기준 바꿔 보기</h2>
      <div className="thresholds">{(['up','down','limit'] as const).map((key,i) =>
        <label key={key}>{['늘었음','줄었음','같은 요일 밤 최대'][i]} <select value={settings[key]}
          onChange={e => setSettings({...settings,[key]:Number(e.target.value)})}>
          {choices[key].map(value => <option key={value} value={value}>{value}{['배 이상','배 이하','번'][i]}</option>)}
        </select></label>)}</div>
      <p role="status"><strong>기준 v1과 달라진 판정 {changed}개</strong></p>
      <button className="btn" onClick={() => setSettings(defaults)}>기본값으로</button>
      <h3>다음 기준 후보(계획)</h3>
      <ul><li>비 오는 밤 따로 보기</li><li>큰 행사가 있는 밤 표시하기</li><li>자료가 쌓이면 같은 요일 밤 수 늘리기</li><li>서울시가 제공하는 모든 장소로 넓히기</li></ul>
    </section>
  </div>
}

export function SeoulGaps() {
  const g = seoulGaps()
  return <section className="gaps" id="gaps"><h3>자료를 모으다 찾은 빈칸 (서울시와 함께 풀 문제)</h3>
    <ol>
      <li><b>지난 밤이 남지 않아요.</b> 실시간 도시데이터는 지금 이 순간만 보여 줘요. 우리는 {meta.first.slice(0, 10)}부터 {interval}분마다 받아 {meta.nights}밤을 쌓았어요.</li>
      <li><b>매출 통계가 늦어요.</b> 상권분석서비스 추정매출은 석 달 단위이고, 12월 18일 현재 {g.lastQuarter}까지 나와 있어요(열린데이터광장 API로 확인).</li>
      <li><b>공원·경기장은 매출 구역 밖이에요.</b> 우리 {g.total}곳 가운데 {g.far}곳은 500m 안에 서울시 상권 구역이 없어 밤 매출 추정이 없어요.</li>
      <li><b>결제는 한 카드사 건수예요.</b> 골목 전체 매출이 아니라 늘었나 줄었나를 보는 신호로만 써요.</li>
    </ol>
    <p className="note">우리가 대신 메우는 것: 밤마다 쌓은 기록과 상인회가 보낸 해 본 일. 서울시와 풀고 싶은 것: 쌓인 지난 밤 자료 공개 주기, 행사 장소의 매출 구역, 골목 단위 집계. 계획이에요.</p>
  </section>
}

/** 받는 서버 구성(docs/본선/기술_구성_1219.md와 api/intake.mjs의 값). 숫자는 시험이 api/intake.mjs와 대조한다. */
export const LIMITS = {chars: 500, perMinute: 5, perPlace: 30, perDay: 300, total: 1000, aiPerDay: 300, aiSeconds: 3, kakaoAiSeconds: 2.5}
export function ServerMap() {
  return <section className="server-map" id="server"><h3>받는 서버 구성</h3>
    <ol>
      <li><b>들어오는 문</b> 이 사이트의 “직접 보내 보기”(<code>POST /api/intake</code>)와 카카오톡 채널 챗봇 연결부(<code>POST /api/kakao</code>, 카카오 i 오픈빌더 스킬 응답 v2.0). 카톡 채널 “골목 성적표”(검색용 ID 골목성적표)의 챗봇이 이 연결부를 불러요(12/19 연결, 비밀 헤더가 맞아야만 받음). 사진은 카카오 파일 서버에서 5MB까지만 받아 AI가 “무엇을 준비했나”만 한 문장으로 읽고(얼굴·인원은 안 읽음) 원본은 저장하지 않아요. 영상은 받은 사실만 답해요. 사진도 1분 5건, 하루 300장까지만 읽어요. 카톡 답장 아래 “보내는 법”·“어젯밤 성적표” 버튼을 누르면 바로 답이 나오고, 골목 이름만 보내면 그 골목 어젯밤 줄을 알려 줘요. 문자·인스타·메일도 같은 처리로 붙여요(계획).</li>
      <li><b>받기</b> Vercel 함수(서울 지역). 글은 {LIMITS.chars}자까지, 브라우저마다(카톡은 같은 채널 사용자마다) 1분에 {LIMITS.perMinute}건, 같은 접속 주소(행사장 와이파이 등)는 1분에 {LIMITS.perPlace}건까지.</li>
      <li><b>정리</b> 먼저 전화번호·이메일·주민번호·계좌 꼴을 지우고, 화면과 같은 정리 규칙으로 날짜·골목·한 일·시각·가게 수를 칸에 넣어요. 골목·날짜·종류가 불확실하거나 말이 흐릴 때만 AI(Gemini)에 물어요(사이트 {LIMITS.aiSeconds}초·카톡 {LIMITS.kakaoAiSeconds}초까지 기다림, 카카오가 5초 안에 답을 받아야 해서. 하루 {LIMITS.aiPerDay}번까지). AI 답은 서버가 목록과 다시 대조해요. 골목·날짜·한 일·시각이 빠졌거나 가게 수가 이상하면 되물어요.</li>
      <li><b>짝짓기</b> 그 골목 그 밤 성적표(30분마다 모은 서울시 자료로 미리 계산해 함수에 심음)를 붙여요. 같은 골목 같은 밤을 한 일·시각·가게 수가 다르게 말한 기록이 이미 있으면 둘 다 남기고 “보류”로 바꿔요(사무국 확인 전).</li>
      <li><b>저장</b> 정해진 칸만 Vercel Blob의 기록 파일 하나에 한 줄 더해요. 원문은 저장하지 않아요. 시연 저장은 하루 {LIMITS.perDay}건, 전체 {LIMITS.total.toLocaleString('ko-KR')}건까지이고, 넘으면 처리·답장만 해요.</li>
      <li><b>돌려주기</b> 서버는 답장과 정리한 칸을 돌려주고, 홍보 글은 그 칸으로 화면에서 만들어요. <code>GET /api/records</code>의 쌓인 기록 수가 늘어나요.</li>
    </ol>
    <p className="note">수집은 우리 서버(srv1)가 30분마다 서울시 실시간 도시데이터를 받아 쌓고, 맥에서 판정해 사이트에 심어요. 자세한 구성은 레포의 docs/본선/기술_구성_1219.md.</p>
  </section>
}
