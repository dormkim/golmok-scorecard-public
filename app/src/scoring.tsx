import { defaults, scoringSteps, type NightValues } from './rejudge'

type Props = {
  night: {date:string; slots: readonly (NightValues["slots"][number] & {time:string})[]}
  nights: readonly NightValues[]
  settings: typeof defaults
  open?: boolean
}

const value = (v: number | string | null) => v?.toLocaleString('ko-KR') ?? '–'

export function Scoring({night,nights,settings,open}: Props) {
  const steps = scoringSteps(night,nights,settings)
  return <details id="scoring" open={open}>
    <summary>이 점수가 나온 과정</summary>
    <p>{night.date} 밤 10시부터 다음 날 새벽 1시까지 30분마다 본 값이에요.</p>
    {(['population','payment'] as const).map(key => {
      const {score,compared,minimum,total,reference} = steps[key]
      const {ratio,status,baseline,used} = score
      if (status === '결제 자료 없음') return <section key={key} data-metric={key}>결제 자료 없음</section>
      const labels = ['줄었음','비슷','늘었음']
      const active = ['내림','비슷','오름'].indexOf(status)
      return <section key={key} data-metric={key}>
        <h3>{key === 'population' ? '사람 · 서울시 추정 인구(명)' : '결제 · 한 카드사 결제 건수(건)'}</h3>
        <p>① 이 밤의 7칸</p>
        <p>② 앞선 같은 요일에 비교한 밤 {compared.length}번</p>
        <p>③ 시간마다 가운데 값이 평소예요. 값이 두 개면 평균을 써요.</p>
        <div className="score-table">
          <table aria-label={key === 'population' ? '시간별 추정 인구' : '시간별 결제 건수'}>
            <thead><tr><th>시각</th><th>이 밤</th>
              {compared.map(n => <th key={n.date}><time dateTime={n.date}>{n.date.slice(5).replace('-','/')}</time></th>)}
              <th>평소</th></tr></thead>
            <tbody>{night.slots.map((slot,i) => <tr key={slot.time}>
              <th scope="row">{slot.time}</th><td className="actual">{value(slot[key])}</td>
              {compared.map(n => <td key={n.date}>{value(n.slots[i][key])}</td>)}
              <td>{value(baseline[i])}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="note">– 는 값이 없거나 비교할 값이 {minimum}개 미만인 칸이에요.</p>
        <p>④ 이 밤과 평소에 모두 값이 있는 {used}칸만 더해요.</p>
        {ratio !== null && <strong>이 밤 {value(total)} ÷ 평소 {value(reference)} ≈ {ratio}배</strong>}
        <p>⑤ 반올림하기 전 값으로 비교해요.</p>
        <div className="score-scale">{labels.map((label,i) =>
          <div key={label} aria-current={active === i ? 'true' : undefined}>{label}
            <small>{[settings.down+' 이하','그 사이',settings.up+' 이상'][i]}</small>
            {active === i && <b>▲ 이 밤</b>}
          </div>)}</div>
        <p>⑥ 7칸 중 값이 4칸 미만이면 판단을 보류해요. 비교할 밤이 {minimum}번 미만이거나 짝이 맞는 칸이 4칸 미만이어도 비교하지 않아요.</p>
        {ratio === null && <strong className="warn">{status}</strong>}
      </section>
    })}
  </details>
}
