import { renderToStaticMarkup } from 'react-dom/server'
// @ts-expect-error — 시험은 node에서 돈다
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { percent, Screen } from './App'
import data from './data/scorecard.json'
import { defaults, rejudge } from './rejudge'
import {
  HUB_BANNER, HUB_END, HUB_TICK, MESSAGES, PLACE_ASK, TIME_ASK,
  buildRows, initialCursor, intakeText, percentOf, replyText,
} from './hub'
import { Hub } from './hub'

const rows = buildRows()
const endHtml = renderToStaticMarkup(<Hub step="end" />)
const hubHtml = renderToStaticMarkup(<Screen hash="#/hub" />)

function judged(name: string, date: string) {
  const place = data.places.find(p => p.name === name)
  const night = place?.nights.find(n => n.date === date)
  if (!place || !night) throw new Error(name + ' ' + date)
  return rejudge(night, place.nights, defaults)
}

describe('중개 서버 시연 #/hub', () => {
  it('모킹 띠가 시연 화면과 첫 화면 링크에 보인다', () => {
    expect(hubHtml).toContain(HUB_BANNER)
    expect(hubHtml).not.toContain('이 주소의 화면을 찾지 못했어요')
    expect(hubHtml).not.toContain('이 밤의 자료가 없어요')
    expect(endHtml).toContain(HUB_BANNER)
    const home = renderToStaticMarkup(<Screen hash="#/" />)
    expect(home).toContain('href="#/hub"')
  })

  it('예시 장소·밤은 성적표에 실제로 있다', () => {
    expect(MESSAGES.length).toBeGreaterThanOrEqual(6)
    expect(MESSAGES.length).toBeLessThanOrEqual(8)
    for (const row of rows) {
      const place = data.places.find(p => p.code === row.placeCode)
      expect(place, row.text).toBeTruthy()
      expect(place!.nights.some(n => n.date === row.date), row.text).toBe(true)
    }
  })

  it('회신·DB의 배수·판정이 rejudge와 같다', () => {
    expect(percentOf(1.2)).toBe(percent(1.2))
    for (const row of rows) {
      const got = judged(row.place!, row.date!)
      expect(row.peopleRatio, row.text).toBe(got.metrics.population.ratio)
      expect(row.peopleStatus, row.text).toBe(got.metrics.population.status)
      expect(row.payRatio, row.text).toBe(got.metrics.payment.ratio)
      expect(row.payStatus, row.text).toBe(got.metrics.payment.status)
      if (row.peopleRatio !== null) expect(endHtml).toContain(String(row.peopleRatio) + '배')
      if (row.payRatio !== null) expect(endHtml).toContain(String(row.payRatio) + '배')
      expect(endHtml).toContain(row.peopleStatus)
      expect(endHtml).toContain(row.payStatus)
    }
    const jam = rows.find(r => r.place === '잠실역' && r.date === '2026-12-17')!
    const reply = replyText(jam)
    const people = judged('잠실역', '2026-12-17').metrics.population
    const pay = judged('잠실역', '2026-12-17').metrics.payment
    expect(reply).toContain(`+${percent(people.ratio!)}%(늘었음)`)
    expect(reply).toContain(`+${percent(pay.ratio!)}%(비슷)`)
    expect(reply).toContain('원인이라는 뜻은 아니에요')
    expect(reply).toContain('○○ 골목 상인회님(예시), 12월 17일 목요일 밤 11시까지 영업 연장하셨네요')
    expect(endHtml).toContain(reply)
  })

  it('시각이 빠진 메시지는 보류이고 되묻는다', () => {
    const missing = rows.filter(r => r.time === null)
    expect(missing.length).toBeGreaterThanOrEqual(1)
    for (const row of missing) {
      expect(row.status).toBe('보류')
      expect(row.ask).toBe(TIME_ASK)
      expect(endHtml).toContain(row.text)
      expect(endHtml).toContain(TIME_ASK)
    }
  })

  it('같은 밤을 다르게 말한 둘은 둘 다 남고 보류다', () => {
    const conflicts = rows.filter(r => r.conflict)
    expect(conflicts).toHaveLength(2)
    expect(new Set(conflicts.map(r => r.placeCode)).size).toBe(1)
    expect(new Set(conflicts.map(r => r.date)).size).toBe(1)
    expect(new Set(conflicts.map(r => r.time)).size).toBe(2)
    for (const row of conflicts) {
      expect(row.status).toBe('보류')
      expect(endHtml).toContain(row.text)
    }
    expect(endHtml).toContain('둘 다 남겨 두고 보류해요')
  })

  it('직접 보낸 문장은 칸·상태·회신으로 이어지고, 없는 장소는 보류다', () => {
    const row = intakeText('어제 잠실역 앞에서 밤 12시까지 버스킹했어요', '2026-12-18 15:00')
    expect(row.place).toBe('잠실역')
    expect(row.date).toBe('2026-12-17')
    expect(row.kind).toBe('행사·공연')
    expect(row.time).toBe('00:00')
    expect(row.status).toBe('상인회 말')
    const got = judged('잠실역', '2026-12-17')
    expect(row.peopleRatio).toBe(got.metrics.population.ratio)
    expect(row.payStatus).toBe(got.metrics.payment.status)
    const reply = replyText(row)
    expect(reply).toContain('원인이라는 뜻은 아니에요')
    expect(reply).toContain(`+${percent(got.metrics.population.ratio!)}%`)
    const unknown = intakeText('어제 달나라 광장에서 열었어요', '2026-12-18 15:00')
    expect(unknown.status).toBe('보류')
    expect(unknown.ask).toBe(PLACE_ASK)
    expect(unknown.peopleRatio).toBeNull()
    expect(replyText(unknown)).toContain(PLACE_ASK)
    expect(replyText(unknown)).not.toMatch(/\d+%/)
    expect(hubHtml).toContain('직접 보내 보기')
    expect(hubHtml).toContain('저장하지 않습니다')
  })

  it('재생은 40초에서 60초 사이이고, 움직임 줄이기를 고르면 끝 상태다', () => {
    expect(HUB_END * HUB_TICK).toBeGreaterThanOrEqual(40_000)
    expect(HUB_END * HUB_TICK).toBeLessThanOrEqual(60_000)
    expect(initialCursor({ reduced: true, step: null, play: true })).toBe(HUB_END)
    expect(initialCursor({ reduced: false, step: null, play: true })).toBe(0)
    expect(initialCursor({ reduced: true, step: '0', play: true })).toBe(0)
  })

  it('화면 글에 저장·후기·손으로 적은 배수를 넣지 않는다', () => {
    const src = readFileSync(new URL('./hub.tsx', import.meta.url), 'utf8')
    expect(src).not.toMatch(/localStorage|sessionStorage|fetch\(|indexedDB/)
    expect(src).not.toMatch(/후기|만족도|리뷰/)
    expect(src).not.toMatch(/\+\d+%/)
    expect(src).not.toContain('1.37')
    expect(src).not.toMatch(/[«»]/)
  })
})

it('운영실에서만 시험 입력을 보이고 예시와 저장 기록을 구분한다', () => {
  const tonight = renderToStaticMarkup(<Screen hash="#/tonight" />)
  expect(tonight).not.toMatch(/운영실 시험 입력|오늘 밤 골목 소식|머물러요/)
  expect(endHtml).toContain('운영실 시험 입력 · 누구나 보낼 수 있고 상인회가 확인한 소식이 아니에요')
  expect(endHtml).toContain('시연 메시지 8건 + 시험 문자 40건')
  expect(endHtml).toContain('예시 회신')
  for (const row of rows) expect(endHtml).toContain(row.received+' · 예시')
})

import { KAKAO_CHAT } from './hub'
describe('카톡 채널 QR', () => {
  it('운영실에 카톡 채널 대화 주소와 QR을 보인다', () => {
    expect(KAKAO_CHAT).toBe('https://pf.kakao.com/_xjcBDX/chat')
  })
})

import { Destinations } from './hub'
describe('쌓인 기록이 가는 곳', () => {
  it('가상 예시 수와 네 곳 링크를 보이고, 실제 기록 수는 받은 값만 쓴다', () => {
    const html = renderToStaticMarkup(<Destinations records={{ total: 7 } as never} />)
    expect(html).toContain('가상 예시 8건')
    for (const h of ['#/tonight', '#/report', '#/use', '#/data']) expect(html).toContain(`href="${h}"`)
    expect(html).toContain('실제로 저장된 기록은 7건')
    expect(renderToStaticMarkup(<Destinations />)).not.toContain('실제로 저장된')
  })
})
