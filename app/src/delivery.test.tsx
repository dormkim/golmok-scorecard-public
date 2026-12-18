import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import data from './data/scorecard.json'
import { ASK, Delivery, morningText, copyText, icsText, placeLink, TIME_HOURS, url } from './delivery'

const words = {up: '늘었음', same: '비슷', down: '줄었음', hold: '판단 보류', short: '비교할 밤 부족'} as never
const place = data.places.find(p => p.nights.some(n => n.metrics.population.ratio !== null))!
const night = place.nights.find(n => n.metrics.population.ratio !== null)!

describe('성적표 받는 법 묻기', () => {
  it('묻는 문장과 네 가지 고르기, 미리보기가 보인다', () => {
    const html = renderToStaticMarkup(<Delivery code={place.code} date={night.date} words={words}/>)
    expect(html).toContain(ASK)
    for (const t of ['어디로', '언제', '어떻게', '누구에게', '카톡', '아침 8시', '두 줄 요약', '사무국만']) expect(html).toContain(t)
    expect(html).toContain('평소의 ' + night.metrics.population.ratio + '배')
  })
  it('자세히 꼴의 7칸 값은 그 밤 자료 그대로', () => {
    const lines = morningText(place.name, night, words, '자세히(7칸)')
    for (const s of night.slots) if (typeof s.population === 'number') expect(lines[2]).toContain(s.population.toLocaleString('ko-KR') + '명')
    expect(lines.join(' ')).toContain('매출이 아니에요')
  })
})

describe('지금 되는 받기: 복사·고정 링크·캘린더 알림', () => {
  const link = placeLink(place.code, night.date)
  it('고정 링크는 개인 별칭 + 앱의 장소 주소 꼴', () => {
    expect(link).toBe('https://golmok-scorecard.vercel.app/#/place/' + place.code + '?night=' + night.date.replaceAll('-', ''))
    expect(url('/place/' + place.code, night.date)).toBe('#/place/' + place.code + '?night=' + night.date.replaceAll('-', ''))
  })
  it('복사 글은 고른 채널·시간을 머리에 두고, 링크 자리에 실제 링크', () => {
    const text = copyText(place.name, night, words, '두 줄 요약', '문자', '아침 10시', link)
    expect(text.split('\n')[0]).toBe('(문자 · 매일 아침 10시)')
    expect(text).toContain('자세히 보기 → ' + link)
    expect(text).not.toContain('→ 링크')
    expect(text).toContain('평소의 ' + night.metrics.population.ratio + '배')
  })
  it('.ics는 매일 고른 시각, 서울 시간, 링크 포함', () => {
    const ics = icsText(place.name, '점심 12시', link, '2026-12-19', '20261218T150000Z')
    const lines = ics.split('\r\n')
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('DTSTART;TZID=Asia/Seoul:20261219T120000')
    expect(lines).toContain('RRULE:FREQ=DAILY')
    expect(lines).toContain('DTSTAMP:20261218T150000Z')
    expect(ics.replace(/\r\n /g, '')).toContain('URL:' + link)
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75)
    expect(ics).toContain('END:VEVENT\r\nEND:VCALENDAR')
    expect(icsText(place.name, '아침 8시', link, '2026-12-19', '20261218T150000Z')).toContain('T080000')
    expect(TIME_HOURS['아침 10시']).toBe(10)
  })
  it('꼬리표: 복사·링크·알림은 구현, 카톡·문자 자동 발송만 계획', () => {
    const html = renderToStaticMarkup(<Delivery code={place.code} date={night.date} words={words}/>)
    for (const t of ['아침 글 복사', '고정 링크 복사', '캘린더 알림 받기(.ics)', '구현', '카톡·문자 자동 발송은 계획']) expect(html).toContain(t)
    expect(html).not.toContain('실제 보내기는 계획')
    expect(html).not.toMatch(/«|»/)
  })
})
