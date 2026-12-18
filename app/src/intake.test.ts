import scorecard from './data/scorecard.json'
import { promotions } from './News'
import { expect, it } from 'vitest'
import cases from './data/intake_cases.json'
import { cleanText, evaluateCases, processText, sameNight, tonightRows } from './intake'

it('직접 만든 문자 40건의 일치 수와 틀린 칸을 기록한다', () => {
  expect(new Set(cases.map(c => c.text)).size).toBe(40)
  const results = evaluateCases(cases)
  expect(results).toHaveLength(40)
  const missed = results.filter(r => r.errors.length)
  console.log('말투 시험장', results.length - missed.length, '/', results.length, missed)
  // 12/18 23:00 규칙만으로 29/40. 더 나빠지면 실패(올라가면 이 숫자를 올린다)
  expect(results.length - missed.length).toBeGreaterThanOrEqual(29)
})

it('기록과 회신에는 원문과 연락처가 없고 모르는 종류는 보류한다', () => {
  const result = processText('광고 01012345678곳 잠실역 어제 23:00', '2026-12-18 09:00', '구청')
  expect(JSON.stringify(result)).not.toMatch(/광고|12345678|"text"/)
  expect(result.row.status).toBe('보류')
  expect(result.row.shops).toBeNull()
})

it('자정과 시작 시각을 회신에 그대로 반영한다', () => {
  const received = '2026-12-18 09:00'
  expect(processText('홍대 어제 12시까지 공연', received, '사무국').row.timeLabel).toBe('00:00')
  expect(processText('홍대 어제 22:00부터 공연', received, '사무국').reply).toContain('10시부터')
})

it('홍보 글은 검증한 칸만 쓰고 효과를 약속하지 않는다', () => {
  const {row} = processText('잠실역 오늘 23:00 공연 대박 손님 2배', '2026-12-18 10:00','사무국')
  const posts = Object.values(promotions(row))
  expect(posts).toHaveLength(4)
  for (const post of posts) {
    expect(post).not.toMatch(/대박|\d+배|매출|효과|보장/)
    expect(post).toContain('잠실역')
  }
  const rows = ['17:59','18:00','23:59','00:00','02:59','03:00'].map(timeLabel=>({...row,timeLabel}))
  expect(tonightRows(rows,new Date('2026-12-19T01:00+09:00'))).toEqual(rows.slice(1,5))
})

it('달력 날짜로 적은 새벽과 밤 날짜를 구분하고 마감 분을 보존한다',()=>{
  const parse = (text:string)=>processText('잠실역 '+text,'2026-12-18 21:00','사장님')
  expect(parse('오늘 밤 11시 30분까지 열었어요').reply).toContain('평소보다 1시간 30분 연장')
  expect(parse('12/19 새벽 1시까지 열었어요').row.date).toBe('2026-12-18')
  expect(parse('내일 23:00 공연').row.date).toBe('2026-12-19')
  for (const count of ['-1','2.5','1000','999','0']) {
    const {row}=parse('어제 23:00 공연 가게 '+count+'곳')
    expect(row.shops).toBeNull()
    expect(row.ask).toBeTruthy()
  }
})

it('오늘 밤 일은 다음 날 아침 성적표에 붙는다고 답하고, 시간 범위는 범위로 말한다', () => {
  const today = processText('잠실역 오늘 밤 11시까지 할인 행사 해요 가게 5곳', '2026-12-19 17:00', '사장님')
  expect(today.reply).toContain('다음 날 아침 성적표에 붙어요')
  const range = processText('홍대 12/17 목요일 버스킹 공연 했습니다 22:30~23:30', '2026-12-18 09:00', '사장님')
  expect(range.reply).toContain('22:30~23:30')
})

it('AI로 보내기 전 개인정보 꼴을 지운다', () => {
  const out = cleanText('성수 오늘 연장 010-1234-5678 a.b@x.co.kr 900101-1234567 계좌 110-123-456789 카드 1234 5678 9012 3456 가게 5곳 23:30')
  expect(out).not.toMatch(/1234-5678|@|900101|456789|9012/)
  expect(out).toContain('가게 5곳 23:30')
})

it('늘었다는 회신에는 같은 밤 다른 곳도 함께 늘었는지 붙는다(상인회 말과 별개, 카드 D12와 같은 수)', () => {
  expect(sameNight('2026-12-12')).toBe(' 같은 밤 24곳 중 6곳이 같이 늘었어요.')
  const outs = scorecard.places.map(p => sameNight('2026-12-12', p.code))
  expect(outs.filter(o => o === ' 같은 밤 다른 23곳 중 5곳이 같이 늘었어요.').length).toBe(6)
  expect(outs.filter(o => o === ' 같은 밤 다른 23곳 중 6곳이 같이 늘었어요.').length).toBe(18)
  expect(sameNight('2099-01-01')).toBe('')
})
