import { describe, expect, it } from 'vitest'
import data from './data/scorecard.json'
import { docent, nightDay, popState, type DocentPlace } from './docent'

const D = '2026-12-17'
type S = string
function place(name: string, pop: S, pay: S, label?: string): DocentPlace {
  const l = label ?? (pop === '오름' && (pay === '비슷' || pay === '내림') ? '사람만 온 밤(다음 행사 후보)'
    : pop === '오름' && pay === '오름' ? '사람과 결제가 함께 늘어난 밤' : `사람 ${pop} · 결제 ${pay}`)
  return { code: name, name, nights: [{ date: D, label: l, metrics: { population: { status: pop }, payment: { status: pay } } }] }
}
const BANNED = /덕분|때문|효과|성공|실패|1등|가장 잘한|순위/

describe('지도 해설(도슨트) 문장', () => {
  it('날짜는 12월 17일(목) 꼴로 코드에서 계산한다', () => {
    expect(nightDay('2026-12-17')).toBe('12월 17일(목)')
  })

  it('늘어난 곳이 없으면 없다고 말한다', () => {
    const lines = docent([place('홍대', '비슷', '비슷'), place('명동', '내림', '비슷')], D)
    // 한 줄만 남으면 나머지 곳 판정을 세어 늘 2줄 이상(점은 보기만이라 «누르면» 문장은 쓰지 않는다)
    expect(lines).toEqual(['12월 17일(목) 밤, 2곳 가운데 사람이 평소 같은 요일 밤보다 늘어난 곳은 없었습니다.',
      '사람이 평소보다 줄어든 곳은 1곳이고, 1곳은 비슷했습니다.'])
    expect(docent([place('홍대', '비슷', '비슷'), place('명동', '비슷', '비슷')], D)[1]).toBe('나머지 2곳은 평소와 비슷했습니다.')
  })

  it('여러 곳이 늘면 곳 수와 이름을 가나다순으로 잇는다', () => {
    const lines = docent([place('홍대', '오름', '오름'), place('건대', '오름', '오름'), place('명동', '비슷', '오름'), place('잠실', '비슷', '비슷')], D)
    expect(lines[0]).toBe('12월 17일(목) 밤, 4곳 가운데 사람이 평소 같은 요일 밤보다 늘어난 곳은 2곳입니다: 건대, 홍대.')
    // 결제만 늘어난 명동은 «그중»에 들지 않는다(사람이 늘어난 곳 가운데에서만)
    expect(lines[1]).toBe('그중 결제도 같이 늘어난 곳은 건대, 홍대입니다.')
    expect(lines).toHaveLength(2)
    // 이름 안에 ·가 있어도 곳 수와 이름 수가 맞아 보이게 쉼표로 잇는다
    expect(docent([place('광화문·덕수궁', '오름', '비슷'), place('명동', '오름', '비슷')], D)[0]).toContain('2곳입니다: 광화문·덕수궁, 명동.')
  })

  it('사람만 온 밤은 기존 화면 문구(결제는 늘지 않은)와 같은 뜻으로, 받침에 맞는 조사로', () => {
    const lines = docent([place('성수카페거리', '오름', '비슷'), place('광화문광장', '오름', '내림'), place('남산공원', '비슷', '비슷')], D)
    expect(lines[0]).toBe('12월 17일(목) 밤, 3곳 가운데 사람이 평소 같은 요일 밤보다 늘어난 곳은 2곳입니다: 광화문광장, 성수카페거리.')
    expect(lines[1]).toBe('광화문광장, 성수카페거리는 사람은 늘었는데 결제는 늘지 않았습니다. 다음 행사 때 영업 시간이나 안내를 바꿔 볼 후보입니다.')
    expect(docent([place('홍대 관광특구', '오름', '비슷')], D)[1]).toMatch(/^홍대 관광특구는 /)
    expect(docent([place('건대입구역', '오름', '비슷')], D)[1]).toMatch(/^건대입구역은 /)
  })

  it('판정 보류는 까닭에 맞춰 곳 수를 말한다', () => {
    const held = docent([place('A', '판단 보류(7번 중 0번)', '비슷'), place('B', '판단 보류(7번 중 3번)', '비슷'), place('C', '비슷', '비슷')], D)
    expect(held.at(-1)).toBe('자료가 덜 들어와 2곳은 판정을 미뤘습니다.')
    const few = docent([place('A', '비교할 밤 부족', '비교할 밤 부족')], D)
    expect(few.at(-1)).toBe('비교할 같은 요일 밤이 모자라 1곳은 판정을 미뤘습니다.')
    const mixed = docent([place('A', '비교할 값 부족', '비슷'), place('B', '판단 보류(7번 중 1번)', '비슷')], D)
    expect(mixed.at(-1)).toBe('자료가 덜 들어오거나 비교할 밤이 모자라 2곳은 판정을 미뤘습니다.')
    // 모르는 값도 보류로 센다
    expect(popState('새 값')).toBe('hold')
  })

  it('네 가지가 다 있어도 4줄을 넘지 않는다', () => {
    const lines = docent([place('가', '오름', '오름'), place('나', '오름', '비슷'), place('다', '판단 보류(7번 중 2번)', '비슷'), place('라', '내림', '내림')], D)
    expect(lines).toHaveLength(4)
  })

  it('그 밤 자료가 없는 곳은 세지 않는다', () => {
    const other: DocentPlace = { ...place('다른 밤', '오름', '오름'), nights: [{ ...place('x', '오름', '오름').nights[0], date: '2026-12-16' }] }
    expect(docent([place('홍대', '비슷', '비슷'), other], D)[0]).toContain('1곳 가운데')
  })

  it('실제 자료의 모든 밤에서 2~4줄, 원인·순위 말이 없고 숫자는 곳 수뿐', () => {
    const dates = [...new Set(data.places.flatMap(p => p.nights.map(n => n.date)))]
    for (const date of dates) {
      const lines = docent(data.places, date)
      expect(lines.length, date).toBeGreaterThanOrEqual(2)
      expect(lines.length, date).toBeLessThanOrEqual(4)
      for (const line of lines) {
        expect(line.match(BANNED)?.[0] ?? null, line).toBeNull()
        expect(line.match(/[«»%]/)?.[0] ?? null, line).toBeNull()
      }
    }
  })
})
