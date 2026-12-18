import data from './data/scorecard.json'
import { monthlyReport, months } from './report'
import { popState, type PopState } from './docent'
import { Delivery } from './delivery'

type Props = {featured:{code:string;date:string}; words:Record<PopState,string>}

const catalog = [
  ["골목×밤 판정", "밤마다 사람 배수·판정·비교한 밤·비 여부·보류", "JSON, 매일 아침", "구현", "/api/nights"],
  ["평소 모습", "장소·요일별로 30분마다 본 서울시 추정 인구의 가운데 값", "JSON", "구현", "/api/baseline"],
  ["해 본 일 × 결과", "연장·행사·할인 등 해 본 일과 그 밤 판정", "JSON", "구현(카톡·웹으로 받은 기록, 지금은 시험 입력)", "/api/records"],
  ["서울시 예측 대비 실제", "서울시 추정 인구와 미리 낸 예측의 차이", "JSON", "구현", "/api/forecast"],
  ["평소보다 붐빔 알림", "밤 10시부터 새벽 1시까지 평소와 비교해요. 장소 코드를 바꿔 보세요. 자료는 5분간 같을 수 있어요.", "JSON(30초마다 끌어가기)", "구현(웹훅은 계획)", "/api/now?place=POI009"],
]

function Formats({featured,words}:Props) {
  const place = data.places.find(p=>p.code===featured.code)
  const night = place?.nights.find(n=>n.date===featured.date)
  if (!place || !night) return <p>예시로 쓸 밤의 자료가 없어요.</p>
  const {ratio,status,nights} = night.metrics.population
  const verdict = words[popState(status)]
  const label = place.name+' · '+night.date
  const result = ratio===null ? verdict : verdict+' (평소의 '+ratio+'배)'
  return <>
    <h2>같은 밤의 결과를 네 가지로 받아요</h2>
    <p>서울시 추정 인구를 앞선 같은 요일 밤 {nights}번과 비교했어요.</p>
    <div className="formats">
      <article><h3>상인회 회신</h3>{label}<br/>사람 수는 {result}</article>
      <article><h3>서울시 보고</h3>{label} 밤 추정 인구는 {result}</article>
      <article><h3>시민 오늘 밤 안내</h3>{label} 밤에는 사람이 {result}. 오늘은 다를 수 있어요. <a href="#/tonight">지금 확인하기</a></article>
      <article><h3>기업·AI용 JSON</h3><code>{JSON.stringify({name:place.name,night:night.date,people:{status,ratio},verdict})}</code></article>
    </div>
  </>
}

function ReportPreview({code}:{code:string}) {
  const place = data.places.find(p => p.code === code) ?? data.places[0]
  const month = months[0]
  const {title, rows} = monthlyReport(place, month, '기록 확인 중')
  return <div className="report-preview">
    <h3>상인회가 받는 자료: 월별 실적 보고서 초안 미리 보기</h3>
    <p className="note">구현 · 장소와 달을 골라 복사·인쇄해요. 사업계획서 “방문 고객수 증가율” 칸에 가장 가까운 공개 자료예요. 사람 수는 방문객 수와 같지 않고, 전체 보고서에 세는 법을 같이 적어요.</p>
    <table><caption>{title}</caption><tbody>{rows.slice(0,4).map(([label,value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table>
    <a href={'#/report?'+new URLSearchParams({place:place.code, month})}>보고서 초안 전체 보기·복사·인쇄</a>
  </div>
}

export function Use(props:Props) {
  return <div className="downloads stack">
    <h1>자료 받기</h1>
    <p>골목별로 밤마다 같은 기준으로 비교해요. 판정을 보류한 밤과 빠진 값도 표시해요.</p>
    <p><a className="btn btn-main" href="#/use?to=grow">서울시·금융과 함께 쓰는 법, 보고서 초안 미리 보기 바로 보기</a></p>
    <div className="downloads-links">{[['/api/now','지금 인구'],['/api/nights','밤별 판정'],['/llms.txt','AI용 안내'],['/today.md','오늘 요약']].map(([href,title])=>
      <a key={href} href={href}>{title} <strong>{href}</strong></a>)}</div>
    <table><thead><tr>{['받는 것','내용','꼴','상태'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{catalog.map(([name,content,format,state,href])=><tr key={name}>
        <th scope="row">{name}<br/><a href={href}>{href}</a></th><td>{content}</td><td>{format}</td><td>{state}</td>
      </tr>)}</tbody>
    </table>
    <section className="panel stack"><h2>상인회의 하루</h2>
      <p>보내는 일은 한 번, 돌아오는 건 네 가지예요. 잘되는 골목의 루틴은 기록이 쌓이면 이 기준을 고쳐 가요.</p>
      <ol className="routine">
        <li><b>저녁 6시 전</b> 오늘 밤 할 일 한 줄 보내기(연장·행사·할인) → 홍보 글 초안을 바로 받아요. 상인회가 확인한 소식만 시민 화면에 올리는 건 계획이에요(지금은 운영실 시험 입력)</li>
        <li><b>밤 10시~새벽 1시</b> 할 일 없음 — 서울시 자료를 30분마다 자동으로 모아요</li>
        <li><b>다음 날 아침 8시</b> 성적표 보기 (자동 발송은 계획) — 그 밤 사람이 평소보다 늘었나, 비슷했나, 줄었나</li>
        <li><b>주 1번</b> 이번 주 해 본 일과 결과 묶음 보기 — 비슷한 골목이 해 본 일도 나란히 보기 (계획)</li>
        <li><a href="#/report"><b>달 1번</b> 월별 실적 보고서 초안 받기</a> · 구현</li>
      </ol>
      <p className="note">상인회가 확인한 소식은 광고가 아니라 상인회 소식으로 표시할 계획이에요. 매출이 오른다고 약속하지 않아요.</p>
    </section>
    <section className="panel stack" id="grow"><h2>성적표가 쌓이면 — 서울시·금융과 함께 쓰는 법</h2>
      <p className="note">“구현” 말고는 우리가 서울시·금융에 내놓는 제안이에요.</p>
      <h3>서울시·자치구와</h3>
      <ul>
        <li><b>구현</b> 장소 화면에서 그 밤 성적표 문장을 비교한 날·출처와 함께 복사해 성과 보고에 붙여요. 한 달 치는 <a href="#/report">월별 보고서 초안</a>으로 받아요.</li>
        <li><b>제안</b> 달빛야장 골목 하나와 행사장 주변 골목 하나에 같은 기준으로 두 달 무료 시범 → 쌓인 기록을 다음 행사 고르기와 성과 인센티브(서울시 검토 단계)의 근거로. 지원금의 몇 %는 받지 않아요.</li>
        <li><b>함께 풀 것</b> 지난 밤 자료 공개 주기, 골목 단위 집계. <a href="#/data">자료와 채점 기준</a></li>
      </ul>
      <ReportPreview code={props.featured.code}/>
      <h3>금융과</h3>
      <ul>
        <li><b>왜</b> 소상공인·개인사업자 대출은 약 90%가 담보·보증이에요(금융위원회, 2026-04). 정부 소상공인 신용평가 항목에서 골목의 밤 기록은 찾지 못했어요.</li>
        <li><b>어떻게</b> 우리는 결제를 쥐지 않으니 직접 빌려주지 않아요. 상인 동의를 받아 허가받은 신용평가사·은행에 골목 기록을 보태는 제휴로 가요.</li>
        <li><b>무엇을</b> 꾸준히 보냈는지, 해 본 일 수, 그 밤 판정 흐름을 골목·상인회 단위로. 가게 단위는 본인 동의와 신용정보 사업자 제휴 뒤에만, 가게 매출은 받지도 팔지도 않아요.</li>
        <li><b>제안</b> 서울신용보증재단은 이미 서울시 상권분석서비스를 운영하고(상권활성화지수), 2023년 보증 고객의 금융 자료로 “경영위기 알람”을 돌려 지원할 곳을 먼저 찾는 사업을 만들었어요. 전통시장·상점가·골목형상점가에 있는 가게를 요건으로 둔 협약보증도 있어요(2025년 11월). 알람은 어느 가게가 위험한지를, 상권 지수는 분기마다 결과를 보여 줘요. 우리는 그 사이를 채워요: 골목이 어젯밤 무엇을 해 봤고 그 밤 사람이 늘었는지를 다음 날 아침에 쌓아, 지원할 골목을 고르고 지원한 뒤 무엇이 통했는지 보는 자료로 쓰자고 제안해요. 상인이 보낸 말은 “상인회 말”로 따로 두고, 결과는 서울시 자료로 재요.</li>
        <li><b>언제 말하나</b> 금융사와 시범으로 기존 지표·연체 결과와 같이 움직이는지 대조한 뒤에요.</li>
      </ul>
    </section>
    <Delivery code={props.featured.code} date={props.featured.date} words={props.words}/>
    <Formats {...props}/>
    <section className="panel stack"><h2>기업과 해 볼 시험 (PoC · 계획)</h2>
      <p>상권을 분석하는 기업은 출점이나 영업시간을 검토할 때, 지도 서비스는 오늘 밤 붐빔을 안내할 때 쓸 수 있어요.</p>
      <p>골목 몇 곳에서 석 달 동안 기업이 자기 지표를 우리 판정 옆에 붙여 같이 움직이는지 봐요.</p>
      <h3>주지 않는 것</h3><p>가게별 매출, 사람 얼굴과 개인 정보, 상인회가 동의하지 않은 자료, 원인 판단은 제공하지 않아요. 결제는 한 카드사의 건수예요.</p>
    </section>
  </div>
}
