import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import data from './data/scorecard.json'
import { Screen, Structure } from './App'
import { PILOT_EMPTY, STRUCTURE_SOURCE, STRUCTURE_TITLE, structureCounts, structureRows } from './structure'

const JUDGED = ['오름', '비슷', '내림']
// 시험 쪽에서 따로 센 값(structure.ts의 셈과 같은 결과여야 한다)
const nights = new Set(data.places.flatMap(p => p.nights.map(n => n.date))).size
const judged = (key: 'population' | 'payment') => data.places.reduce((sum, p) => sum + p.nights.filter(n => JUDGED.includes(n.metrics[key].status)).length, 0)
const judgedPlaces = (key: 'population' | 'payment') => data.places.filter(p => p.nights.some(n => JUDGED.includes(n.metrics[key].status))).length

describe('이 성적표의 구조', () => {
  const html = renderToStaticMarkup(<Structure/>)
  it('제목·설명·출처와 네 줄이 다 나온다', () => {
    expect(html).toContain(STRUCTURE_TITLE)
    expect(html).toContain(STRUCTURE_SOURCE)
    const rows = structureRows(data.places)
    expect(rows).toHaveLength(4)
    for (const r of rows) { expect(html).toContain(r.form); expect(html).toContain(r.ours) }
    expect(html.match(/class="st-row /g)).toHaveLength(4)
  })
  it('“시범에서 모을 칸”은 둘, “구현”도 둘', () => {
    expect(html.match(/st-pilot/g)).toHaveLength(2)
    expect(html.match(/st-ready/g)).toHaveLength(2)
    expect(html.split(PILOT_EMPTY).length - 1).toBe(2)
  })
  it('표시된 값은 scorecard.json에서 센 값과 같다', () => {
    const c = structureCounts(data.places)
    expect(c).toEqual({
      places: data.places.length, nights,
      population: { places: judgedPlaces('population'), judged: judged('population') },
      payment: { places: judgedPlaces('payment'), judged: judged('payment') },
    })
    expect(html).toContain(`${data.places.length}곳 · ${nights}밤 쌓임 · 사람 판정이 난 장소·밤 ${judged('population')}번`)
    expect(html).toContain(`결제 판정이 난 곳 ${judgedPlaces('payment')}곳 · 장소·밤 ${judged('payment')}번`)
  })
  it('서식 칸과 뜻이 같지 않으니 가까운 값으로 말한다(“채웁니다” 없음, 세는 법 함께)', () => {
    expect(STRUCTURE_TITLE).not.toMatch(/채웁니다/)
    expect(html).not.toMatch(/채움|채웁니다/)  // 12/18 검토: 칸 옆 “채움”도 뜻을 넘음
    expect(html).not.toContain('결과보고서')  // 12/18 검토: 이 칸은 신청용 사업계획서의 목표 칸
    expect(html).toContain('가장 가까운 공개 자료')
    expect(html).toContain('방문객 수와 같지 않음')
    expect(html).toContain('매출액 아님')
  })
  it('보기 전용: 누르는 것이 없고, 원인·순위 말이 없다', () => {
    expect(html).not.toMatch(/<(a|button|input|select)\b/)
    expect(html).not.toMatch(/덕분|때문|순위|1등/)
  })
  it('자료와 한계 화면 위쪽에 있고, 첫 화면에는 여는 링크 하나', () => {
    const about = renderToStaticMarkup(<Screen hash="#/about"/>)
    expect(about.indexOf(STRUCTURE_TITLE)).toBeLessThan(about.indexOf('<h1>자료와 한계</h1>'))
    const home = renderToStaticMarkup(<Screen hash="#/"/>)
    expect(home.match(/이 성적표의 구조 보기/g)).toHaveLength(1)
    expect(home).toContain('href="#/data?to=structure">이 성적표의 구조 보기</a>')
  })
})
