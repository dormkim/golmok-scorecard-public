import { describe, expect, it } from 'vitest'
// @ts-expect-error — 시험은 node에서 돈다
import { readFileSync } from 'node:fs'
// 쉬운말 사전(.claude/쉬운말_사전.tsv, 12/16 팀 «뉴스·레퍼런스에 나온 말로»)에서 바꾼 말이 화면 글에 다시 들어오지 않게 막는다.
// «사람과 결제가 남았나»·«함께 남은 밤»은 12/17 팀 «함께 남은 밤이 무슨 말이야»로 «늘었나 줄었나»·«함께 늘어난 밤»으로 바꿈.
const BANNED: [RegExp, string][] = [
  [/견주|견줘|견준/, '비교하다'],
  [/에 대어|매긴/, '정한·비교해'],
  [/붐비는 정도/, '혼잡도'],
  [/옆 골목/, '주변 골목'],
  [/남아요|남는 곳|남는지/, '머물러요·머무는'],
  [/문턱|기준선/, '기준'],
  [/남았나|남은 밤|남았는지/, '늘었나 줄었나·늘어난 밤'],
  // 12/17 저녁 운영 도우미 우편(공용 사전으로 화면을 돌린 결과)과 공용_교정 18·20
  [/값이 덜 와서/, '자료가 덜 들어와서'],
  [/저장본 내려받기/, '저장해 둔 사본 받기'],
  [/재 보는 시범/, '비교해 보는 시범'],
  [/것<\/h2>/, '소제목은 명사로'],
]
describe('화면 글은 쉬운말 사전대로', () => {
  // docent.ts: 첫 화면 지도 해설 문장(12/18), structure.ts: 이 성적표의 구조(12/18), aeo.ts: AI 검색용 today.md·llms.txt·head 글(12/18)
  for (const f of ['App.tsx', 'tonight.ts', 'live.ts', 'policies.ts', 'docent.ts', 'structure.ts', 'aeo.ts']) {
    it(f, () => {
      const src = readFileSync(new URL('./' + f, import.meta.url), 'utf-8')
      for (const [re, use] of BANNED) expect(src.match(re)?.[0] ?? null, `${f}: «${use}»로`).toBeNull()
      // 화면에 나가는 글(주석 밖)에는 « »를 쓰지 않는다(공용_교정 18). 주석 줄은 빼고 본다.
      // 줄 끝 주석은 앞이 빈칸·;·,·)·}일 때만 지운다: 주소(https://) 속 // 뒤 글을 놓치지 않게(12/17 change-verifier)
      const ui = src.split('\n')
        .filter((l: string) => !/^\s*(\/\/|\/\*\*?|\*)/.test(l))
        .map((l: string) => l.replace(/(^|[\s;,)}])\/\/.*$|\/\*.*?\*\//g, '$1'))
        .join('\n')
      expect(ui.match(/[«»]/)?.[0] ?? null, `${f}: 인용은 “ ”로`).toBeNull()
    })
  }
  it('자료에서 화면으로 들어가는 글(scorecard.json)에도 « »가 없다', () => {
    const json = readFileSync(new URL('./data/scorecard.json', import.meta.url), 'utf-8')
    expect(json.match(/.{0,30}[«»].{0,30}/)?.[0] ?? null).toBeNull()
  })
})
