import { describe, expect, it } from 'vitest'
// @ts-expect-error — 시험은 node에서 돈다
import { readFileSync, readdirSync } from 'node:fs'
import data from './data/scorecard.json'
import { FIREFLY, LANDMARK, MOONLIGHT, POLICIES, policiesFor } from './policies'

// 제도 문장은 근거 카드 원문과 맞아야 한다(숫자를 지어내지 않기). 카드 폴더: docs/pitch/cards
const dir = new URL('../../docs/pitch/cards/', import.meta.url)
const files: string[] = readdirSync(dir)
const card = (id: string) => {
  const f = files.find(x => x.startsWith(id + '_'))
  expect(f, id + ' 카드').toBeTruthy()
  return readFileSync(new URL(f!, dir), 'utf-8') as string
}
const original = (text: string) => (text.split(/^## 원문\s*$/m)[1] ?? '').split(/^## /m)[0].normalize('NFKC')
const field = (text: string, key: string) => text.match(new RegExp('^' + key + ': *(.+)$', 'm'))?.[1].trim()

describe('서울시 제도 — 근거 카드와 대조', () => {
  for (const [id, x] of Object.entries(POLICIES)) {
    it(id, () => {
      const t = card(id)
      expect(x.card).toBe(id)
      expect(field(t, '출처URL')).toBe(x.url)
      expect(field(t, '발표일')).toBe(x.date)
      // 숫자는 단위와 함께 원문 구절(quotes)에 있어야 하고, 구절은 카드 «## 원문» 절에 그대로 있어야 한다(전각 ｍ 등은 NFKC로 맞춤)
      const raw = original(t)
      if (id === 'P06') expect(x.line).toBe(raw.trim().split('\n')[0])
      for (const q of x.quotes) expect(raw, `${id} 원문에 «${q}»`).toContain(q.normalize('NFKC'))
      for (const [, n, unit] of x.line.matchAll(/(\d+(?:\.\d+)?)\s*(%|m|억|시|분|번|회|개|곳|일|월)?/g)) {
        const units = unit === '번' || unit === '회' ? '(번|회)' : unit ? unit : ''
        const re = new RegExp('(^|[^\\d])' + n.replace('.', '\\.') + '\\s*' + units)
        expect(x.quotes.some(q => re.test(q.normalize('NFKC'))), `${id}: «${n}${unit ?? ''}»를 받치는 원문 구절`).toBe(true)
      }
      for (const w of x.stage ?? []) expect(x.line, `${id}: 단계 낱말 «${w}»`).toContain(w)
      expect(x.line).not.toMatch(/덕분|때문|효과|늘어났|늘렸|늘린|지금도/)
    })
  }
  it('단계 낱말이 문장에서 빠지면 안 된다(검토→«준다», 행정예고→«확정»)', () => {
    expect(POLICIES.P04.stage).toContain('검토')
    expect(POLICIES.L10.stage).toEqual(['행정예고', '확정 전'])
    expect(POLICIES.P05.stage).toContain('발표했어요')
    expect(POLICIES.P11.stage).toContain('운행한다고')
  })
  it('장소 목록 전체를 고정', () => {
    expect(FIREFLY).toEqual({POI095: '반포한강공원', POI003: '명동', POI083: 'DDP', POI088: '광화문', POI007: '홍대입구역'})
    expect([...LANDMARK].sort()).toEqual(['POI009', 'POI083', 'POI088', 'POI091', 'POI093', 'POI095', 'POI105'])
  })
  it('장소 코드는 모두 우리 24곳 안', () => {
    const codes = new Set(data.places.map(p => p.code))
    for (const c of [...Object.keys(MOONLIGHT), ...Object.keys(FIREFLY), ...LANDMARK]) expect(codes.has(c), c).toBe(true)
  })
  it('달빛야장 겹치는 곳은 P03 카드에 적힌 넷(건대입구역·사당역·가로수길·창동)', () => {
    const t = card('P03')
    expect(t).toContain('건대입구역, 사당역, 가로수길, 창동')
    expect(Object.keys(MOONLIGHT).map(c => data.places.find(p => p.code === c)!.name).sort())
      .toEqual(['가로수길', '건대입구역', '사당역', '창동 신경제 중심지'])
    for (const yard of Object.values(MOONLIGHT)) for (const part of yard.split('·')) expect(t).toContain(part)
  })
  it('반딧불이버스 정류 이름은 P11 원문에 있음', () => {
    const t = card('P11')
    for (const stop of Object.values(FIREFLY)) expect(t).toContain(stop)
  })
  it('규칙: 사당역은 상품권·성과 지원·도로점용, 명동은 반딧불이버스만, 잠실역은 없음', () => {
    expect(policiesFor('POI029').map(h => h.policy.card)).toEqual(['P05', 'P04', 'L10'])
    expect(policiesFor('POI003').map(h => h.policy.card)).toEqual(['P11'])
    expect(policiesFor('POI083').map(h => h.policy.card)).toEqual(['P11', 'P06'])
    expect(policiesFor('POI119')).toEqual([])
  })
})
