import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import data from './data/scorecard.json'
import { pctText } from './App'
import scenesRaw from './scenes.tsx?raw'
// @ts-expect-error — 시험은 node에서 돈다
import { readFileSync } from 'node:fs'
import rejudgeRaw from './rejudge.ts?raw'
import { HIGH, HOLD_MIN, LOW, SCENES } from './scenes'
import { Try, TRY_WARN } from './try'

const at = (n: number) => renderToStaticMarkup(<Try pct={pctText} scene={n-1}/>)
const sceneOf = (html: string) => html.slice(html.indexOf('data-scene='), html.indexOf('scn-nav'))
const src: string = scenesRaw
const cssRaw = readFileSync(new URL('./style.css', import.meta.url), 'utf8')

describe('S-006 다섯 장면', () => {
  it('장면은 다섯, 순서는 왜 어려운가 → 어떻게 모으나 → 쌓임 → 기준 → 세 화면', () => {
    expect(SCENES.map(s => s.key)).toEqual(['why', 'how', 'stack', 'rule', 'three'])
    SCENES.forEach((s, i) => {
      const html = at(i + 1)
      expect(html).toContain(`data-scene="${s.key}"`)
      expect(html).toContain(s.title)
      expect(html).toContain(`${i + 1} / 5`)
    })
  })
  it('기준선은 자료의 기준값(prep RULES)을 그대로 쓰고, 보류 기준은 다시 판정 코드와 같다', () => {
    expect([LOW, HIGH]).toEqual(data.meta.thresholds)
    expect(rejudgeRaw).toContain(`count < ${HOLD_MIN}`)
    const rule = sceneOf(at(4))
    expect(rule).toContain('+' + Math.round((HIGH - 1) * 100) + '%')
    expect(rule).toContain('−' + Math.round((1 - LOW) * 100) + '%')
    expect(rule).toContain(`7번 중 ${HOLD_MIN}번보다 적게 오면 판단 보류`)
  })
  it('기본 선택(잠실역 최근 밤) 결제는 자료 값이 떨어지는 칸 이름으로 읽힌다(자료에서 계산, 밤이 바뀌어도)', () => {
    const night = data.places.find(p => p.name === '잠실역')!.nights[0]
    const r = night.metrics.payment.ratio
    expect(r).not.toBeNull()
    const label = r! >= HIGH ? '늘었음' : r! <= LOW ? '줄었음' : '비슷'
    const sign = r! >= 1 ? '+' : '−'
    expect(sceneOf(at(4))).toContain(sign + Math.round(Math.abs(r! - 1) * 100) + '% → ' + label)
  })
  it('숫자 % 를 코드에 박지 않고, 원인 말·저장이 없다', () => {
    const text = src.replace(/^\s*(\*|\/\/|\/\*\*).*$/gm, '')
    expect(text).not.toMatch(/\d+(\.\d+)?\s*%/)
    expect(text).not.toMatch(/덕분|때문|효과가 있/)
    expect(text).not.toMatch(/localStorage|sessionStorage|fetch\(|indexedDB/)
    expect(text).toContain('매출액이 아님')
  })
  it('예시 입력이 나오는 장면(②③⑤)에는 시연용 경고가 장면 안에 있다', () => {
    for (const n of [2, 3, 5]) expect(sceneOf(at(n))).toContain(TRY_WARN)
    expect(sceneOf(at(3))).toContain('예시')
  })
  it('움직임 줄이기면 애니메이션을 끈다(끝 모습이 기본 모습)', () => {
    expect(cssRaw).toMatch(/prefers-reduced-motion:reduce\)\{\*\{animation:none!important/)
    // 장면 애니메이션은 처음 모습만 정한다(backwards/both), 끝 모습을 keyframes to로 바꾸지 않는다
    const kf = cssRaw.slice(cssRaw.indexOf('S-006 다섯 장면'))
    expect(kf).not.toMatch(/@keyframes[^{]+\{[^}]*\bto\{/)
  })
  it('① 빈 고리는 “찾지 못함”으로 말한다', () => {
    const why = sceneOf(at(1))
    expect(why).toContain('찾지 못함')
    expect(why).not.toMatch(/없다\b|없습니다/)
  })
  it('⑤ 세 화면: 공공의 목적·장사를 더 잘하게·결제 흐름부터, 꼬리표', () => {
    const three = sceneOf(at(5))
    for (const t of ['공공의 목적', '장사를 더 잘하게', '결제 흐름부터', '제안', '제안', '살을', '뼈']) expect(three).toContain(t.replace('살을', '살(무료 성적표)을'))
  })
})
