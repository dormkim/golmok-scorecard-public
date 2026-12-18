import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Screen } from './App'

const render = (hash: string) => renderToStaticMarkup(<Screen hash={hash}/>)

describe('첫 화면 카드 설명과 상인회 하루', () => {
  it('카드 다섯마다 한 줄 설명이 있다', () => {
    const html = render('#/')
    expect([...html.matchAll(/class="flow-desc"/g)].length).toBe(5)
    expect(html).toContain('상인회가 카톡 채널이나 사이트로 편한 말투로 보내요(문자·메일은 계획)')
  })
  it('자료 받기에 상인회 하루 다섯 단계, 계획 표시, 매출 약속 없음', () => {
    const html = render('#/use')
    expect(html).toContain('상인회의 하루')
    expect(html).toContain("계획")
    expect(html).toContain("월별 실적 보고서 초안 받기</a> · 구현")
    const list = html.match(/<ol class="routine">(.*?)<\/ol>/)![1]
    expect([...list.matchAll(/<li>/g)].length).toBe(5)
    expect(html).toContain('매출이 오른다고 약속하지 않아요')
  })
})
