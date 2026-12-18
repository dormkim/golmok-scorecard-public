import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Try } from "./try"
import { Screen, pctText } from './App'
import tryRaw from './try.tsx?raw'
import { LEDGER_NOTE, PRESETS, SAME_LINE, TRY_TITLE, TRY_WARN, parseLine } from './try'

const page = renderToStaticMarkup(<Try pct={pctText}/>)
const src: string = tryRaw

describe('S-006 시범 미리보기(시연용 예시)', () => {
  it('제목과 시연용 경고가 맨 위와 단계마다 나온다', () => {
    expect(page).toContain(TRY_TITLE)
    // 맨 위 1번 + 단계 카드 넷
    expect(page.split(TRY_WARN).length - 1).toBe(5)
    expect(page).not.toContain('이 밤의 자료가 없어요')
  })
  it('예시 한 줄 셋을 고를 수 있고 첫 단계에 카톡 말풍선이 보인다', () => {
    for (const t of PRESETS) expect(page).toContain(t)
    expect(page).toContain('class="bubble"')
  })
  it('정해진 규칙으로 종류와 시각을 나눈다', () => {
    expect(parseLine('오늘 밤 11시까지 열었어요')).toEqual({ kind: '영업 연장', time: '23:00' })
    expect(parseLine('골목 입구에 안내판을 세웠어요')).toEqual({ kind: '안내', time: null })
    expect(parseLine('가게 앞 공연을 했어요')).toEqual({ kind: '행사', time: null })
    expect(parseLine('손님이 많았어요')).toEqual({ kind: '기타', time: null })
  })
  it('숫자를 글로 박지 않고, 원인 말·매출액을 쓰지 않고, 어디에도 저장하지 않는다', () => {
    const text = src.replace(/^\s*(\*|\/\/|\/\*\*).*$/gm, '')
    expect(text).not.toMatch(/\d+(\.\d+)?\s*%/)
    expect(text).not.toMatch(/덕분에|때문에|효과가 있/)
    expect(text).not.toMatch(/매출액(이|을|은)\s*(늘|올|봅)/)
    expect(text).toContain('매출액이 아님')
    expect(text).not.toMatch(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|indexedDB/)
    expect(text).toContain('verdictText')
    // 같은 줄 문장의 «덕분인지»는 원인을 말하지 않는다는 선언이라 예외
    expect(SAME_LINE).toContain('원인(덕분인지)은 말하지 않습니다')
    expect(LEDGER_NOTE).not.toMatch(/덕분|때문/)
  })
  it('첫 화면 안내 카드에 들어오는 버튼이 있다', () => {
    const home = renderToStaticMarkup(<Screen hash="#/"/>)
    expect(home).toContain('href="#/hub">① 연락 한 통')
    expect(home.indexOf('href="#/hub">① 연락 한 통')).toBeGreaterThan(home.indexOf('id="flow-title"'))
  })
})
