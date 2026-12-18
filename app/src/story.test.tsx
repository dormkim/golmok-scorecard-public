import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Screen } from './App'
import { AUDIENCES, PARTIES, STEPS, STORY_END, STORY_GAP, STORY_TITLE, Story } from './story'

const home = renderToStaticMarkup(<Screen hash="#/"/>)
const story = renderToStaticMarkup(<Story/>).match(/<section class="story"[^>]*>(.*?)<\/section>/)?.[1] ?? ''
const text = story.replace(/<[^>]+>/g, '')

describe('첫 화면 이야기(세 주체·빈 고리·세 단계)', () => {
  // 12/18 밤 조직 토의: 성적표 → 세 주체 카드 → 지도·목록 → 이 이야기(맨 아래 “왜 우리가”)
  it('첫 화면은 이야기 대신 안내와 목록을 보인다', () => {
    expect(story).not.toBe('')
    expect(home).not.toContain('class="story"')
    expect(home).not.toContain('id="audience-title"')
    expect(home.indexOf('id="flow-title"')).toBeGreaterThan(0)
    expect(home.indexOf('id="all-places"')).toBeGreaterThan(home.indexOf('id="flow-title"'))
    expect(home).toContain('id="scorecard"')
  })
  it('제목·세 주체·세 단계·빈 고리·끝 문장이 다 나온다', () => {
    expect(text).toContain(STORY_TITLE.replace('. ', '.'))
    for (const p of PARTIES) { expect(text).toContain(p.who); expect(text).toContain(p.has); expect(text).toContain(p.hard) }
    for (const s of STEPS) { expect(text).toContain(s.n); expect(text).toContain(s.t); for (const x of s.parts ?? []) expect(text).toContain(x.v) }
    expect(text).toContain(STORY_GAP)
    expect(text).toContain(STORY_END)
    expect(story.match(/<circle /g)).toHaveLength(4)
  })
  it('구현·계획·제안 꼬리표가 붙는다(금융은 제안, 카톡 한 줄은 구현)', () => {
    expect(story).toContain('chip-now')
    expect(story).toContain('chip-plan')
    expect(story).toContain('chip-wait')
    expect(STEPS[0].tag).toBe('구현')
    expect(STEPS[2].tag).toBe('제안')
    // 12/19 카톡 채널 연결 뒤: 살(성적표)과 뼈(현장 기록 쌓기) 모두 구현
    expect(STEPS[1].tag).toBeUndefined()
    expect(STEPS[1].parts!.map(x => x.tag)).toEqual(['구현', '구현'])
    expect(PARTIES.find(p => p.key === 'bank')!.with.map(w => w.tag)).toEqual(['제안'])
    // 12/18 검토: 지금 되는 건 성적표뿐, 시범·기록 받기는 계획(문장 전체에 “구현”을 붙이지 않는다)
    expect(PARTIES.find(p => p.key === 'city')!.with).toEqual([{ v: '같은 기준의 다음 날 성적표를 줌', tag: '구현' }, { v: '시범을 받음', tag: '계획' }])
    expect(PARTIES.find(p => p.key === 'shop')!.with.map(w => w.tag)).toEqual(['구현', '구현'])
  })
  it('증거 문장은 지도 해설에 한 번만(이야기에 다시 넣지 않음), 세 주체 상세는 접어 둔다', () => {
    expect(story).not.toContain('story-sentence')
    const first = home.match(/class="docent-lines"><p>([^<]+)</)![1]
    expect(home.split(first).length - 1).toBe(1)
    expect(story).toMatch(/<details class="parties-more"><summary>[^<]+<\/summary><ul class="parties">/)
  })
  it('근거보다 세게 말하지 않는다: 빈 고리는 “찾지 못함”, 채움·결과보고서·원인 말 없음', () => {
    expect(STORY_GAP).toContain('찾지 못함')
    // 증거 문장(그 밤 해설)은 날마다 바뀌므로 고정 문구만 본다
    const fixed = [STORY_TITLE, STORY_GAP, STORY_END, ...PARTIES.flatMap(p => [p.has, p.hard, ...p.with.map(w => w.v)]), ...STEPS.flatMap(s => [s.t, s.d ?? '', ...(s.parts ?? []).map(x => x.v)])].join(' ')
    expect(fixed).not.toMatch(/없다|없습니다/)
    expect(fixed).not.toMatch(/채움|채웁니다|결과보고서|덕분|때문/)
  })
  it('다른 밤을 다시 볼 때는 이야기를 띄우지 않는다', () => {
    const first = '2026-12-12'
    expect(renderToStaticMarkup(<Screen hash={'#/?night=' + first.replaceAll('-', '')}/>)).not.toContain('class="story"')
  })
  it('자료가 늦은 날은 이야기 증거 칸에도 늦었다고 적는다(갱신 실패를 숨기지 않음)', () => {
    const late = renderToStaticMarkup(<Story late lines={['예시 문장']} cta="가장 최근 밤 성적표 보기" go={() => {}}/>)
    expect(late).toContain('class="story-late">전날 밤 자료가 아직 안 들어왔어요')
    expect(renderToStaticMarkup(<Story lines={['예시 문장']} cta="어젯밤 성적표 보기" go={() => {}}/>)).not.toContain('story-late')
  })
  it('세 주체 카드: 숫자를 새로 쓰지 않고, 결제는 건수(매출액이 아님), 꼬리표로 구현·계획·제안을 가른다', () => {
    const fixed = AUDIENCES.flatMap(a => [a.who, a.aim, a.say, ...a.tags.map(t => t.v)]).join(' ')
    expect(fixed).not.toMatch(/[0-9]+ ?%|[0-9]+배/)
    expect(fixed).not.toMatch(/없다|없습니다|덕분|때문|방문객 수/)
    expect(fixed.replace('매출의 구조', '').replace('매출액이 아니에요', '')).not.toContain('매출')
    expect(AUDIENCES.map(a => a.who)).toEqual(['서울시·자치구', '상인회', '기업·금융'])
    expect(AUDIENCES.find(a => a.key === 'shop')!.tags).toContainEqual({ v: '카톡 한 줄 기록', tag: '구현' })
    expect(AUDIENCES.find(a => a.key === 'biz')!.tags.map(t => t.tag)).toEqual(['구현', '제안', '제안'])
    expect(home).toContain('&amp;to=report')
    expect(home).toContain('사람은 늘었는데 결제는 늘지 않은 곳')
    expect(home).toContain('<h2 id="candidates">')
  })
})
