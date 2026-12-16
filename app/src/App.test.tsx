import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import data from './data/scorecard.json'
import { Screen, SlotTable, featured, isHomeLate, ruleBanner } from './App'

describe('저장본 화면', () => {
  const place = data.places[0]
  it.each([
    ['#/', '골목 성적표'], ['#/place/' + place.code, place.name],
    ['#/guide', '방문객 안내'], ['#/about', '자료와 한계'],
  ])('%s 본문과 출처', (hash, title) => {
    const html = renderToStaticMarkup(<Screen hash={hash} />)
    expect(html).toContain('<h1>' + title + '</h1>')
    expect(html).toContain(data.meta.citation)
  })

  it('결측과 실제 0건을 구별한다', () => {
    const html = renderToStaticMarkup(<SlotTable slots={[
      { time: '22:00', population: null, payment: null },
      { time: '22:30', population: 100, payment: 0 },
    ]} />)
    expect(html).toContain('<td>수집 없음</td><td>값이 그대로(갱신 안 됨)</td>')
    expect(html).toContain('<td>100</td><td>0</td>')
  })
})

const render = (hash: string) => renderToStaticMarkup(<Screen hash={hash}/>)
describe('홈 늦은 자료', () => {
  it.each([
    ['02:59:59', '2026-12-17', false],
    ['03:00:00', '2026-12-17', true],
    ['10:00:00', '2026-12-18', false],
    ['10:00:00', '2026-12-17', true],
  ] as const)('서울 12월 19일 %s, 최근 밤 %s', (time, date, late) => {
    expect(isHomeLate(date, new Date('2026-12-19T'+time+'+09:00'))).toBe(late)
  })

  it('늦은 자료 띠는 가장 최근 밤에서만 보인다', () => {
    const [latest, older] = data.places[0].nights
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(latest.date).getTime() + 48 * 3600_000)
      expect(render('#/')).toContain('<p role="status" class="warn">전날 밤 자료가 아직 안 들어왔어요. 지금 보이는 건 ')
      expect(render('#/')).toContain('밤이에요. 마지막으로 자료를 받은 때는 '+data.meta.last+'이에요.')
      expect(render('#/?night='+older.date.replaceAll('-', ''))).not.toContain('전날 밤 자료가 아직 안 들어왔어요')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('밤별 주소와 상태', () => {
  const p = data.places.find(p=>p.nights.some(n=>n.label.startsWith('결제 판단 보류')))!
  const night = p.nights.find(n=>n.label.startsWith('결제 판단 보류') && n !== p.nights[0])!
  const query = '?night='+night.date.replaceAll('-','')
  it('선택한 밤으로 목록과 상세를 왕복한다', () => {
    const home = render('#/'+query)
    expect(home).toContain('#/place/'+p.code+query)
    expect(home).toContain('결제 값이 덜 와서 판단 보류(7번 중 '+night.metrics.payment.count+'번만 옴)')
    const detail = render('#/place/'+p.code+query)
    for(const text of ['#/'+query,'결제 값이 덜 와서 판단 보류','<svg','서울시 예보','한 줄 설명','이 골목의 밤들','값 없음','값이 그대로(갱신 안 됨)']) expect(detail).toContain(text)
    expect(detail).not.toContain('0.00배')
    const candidates = home.split('사람은 늘었는데 결제는 늘지 않은 곳')[1].split('</section>')[0]
    expect(candidates).not.toContain(p.name)
  })
  it('없는 날짜를 최신 밤으로 바꾸지 않는다',()=>expect(render('#/?night=19000101')).toContain('이 밤의 자료가 없어요'))
  it.each(['#/','#/guide','#/about','#/place/'+p.code])('%s의 자료 상태',path=>{
    for(const [state,text] of [['empty','값 없음'],['loading','여는 중'],['error','읽지 못했어요']]) expect(render(path+'?state='+state)).toContain(text)
  })
  it('안내와 자료 한계의 핵심 내용',()=>{
    const html=render('#/guide?state=late')
    for(const text of ['행사 끝나는 시각','새 자료가 한동안 안 들어왔어요','여기로 안내']) expect(html).toContain(text)
    expect(render('#/about')).toContain('한 카드사')
    expect(render('#/')).toContain('가장 최근 밤')
  })
})

describe('화면 숫자 확인', () => {
  it.each([
    ['사당역', '20261204', '15:30 예보 기준'],
    ['광화문광장', '20261212', '사람 늘었어요 · 결제 자료 없음'],
    ['북창동 먹자골목', '20261212', '사람 늘었어요 · 결제 값이 덜 와서 판단 보류(7번 중 3번만 옴)'],
    ['동대문역', '20261213', '사람 평소와 비슷 · 결제 비교할 밤 부족'],
  ])('%s 선택한 밤의 설명', (name, date, expected) => {
    const p = data.places.find(place => place.name === name)!
    const html = render('#/place/' + p.code + '?night=' + date)
    expect(html.split('이 골목의 밤들')[0]).toContain(expected)
  })
  it('판정이 난 지표의 배수에 «참고»를 붙이지 않는다', () => {
    expect(render('#/?night=20261213')).not.toContain('참고 ')
    const p = data.places.find(place => place.name === '동대문역')!
    expect(render('#/place/' + p.code + '?night=20261213').split('이 골목의 밤들')[0]).not.toContain('참고 ')
  })
  it('비교할 밤이 부족한 방문객 안내에 이유를 표시한다', () => {
    expect(render('#/guide?night=20261127')).toContain('평소 값 없음(비교할 밤 부족)')
  })
  it('방문객 안내에 그 밤 문화행사 정보를 원문 시간 글과 함께 붙인다', () => {
    const html = render('#/guide?night=20261212')
    expect(html).toContain('서울시 문화행사 정보')
    expect(html).toContain('2026 광화문마켓')
    expect(html).toContain('(금-토) 17:30~22:30')
    expect(render('#/guide?night=20261125')).not.toContain('2026 광화문마켓')
    expect(render('#/guide?night=20261211')).toContain('2026 광화문마켓')
    expect(render('#/guide?night=20261210')).not.toContain('2026 광화문마켓')
  })
  it('고른 밤의 요일과 출처를 표시한다', () => {
    const html = render('#/?night=20261212')
    expect(html).toContain('12/12(토) 밤')
    expect(html).toContain('결제는 한 카드사 건수라 매출액이 아닙니다')
  })
})

describe('기본 기준이 아니에요 알림', () => {
  it('손잡이를 안 바꾸면 띠가 없다', () => expect(ruleBanner([], false)).toBeNull())
  it('문턱을 바꿨는데 결과가 같아도 띠는 뜬다', () => {
    const b = ruleBanner(['늘었다고 보는 기준 1.3배'], false)!
    expect(b).toContain('기본 기준이 아니에요')
    expect(b).toContain('결과가 기본과 같아요')
  })
  it('결과가 달라지면 «같아요»를 붙이지 않는다', () => {
    const b = ruleBanner(['늘었다고 보는 기준 1.5배'], true)!
    expect(b).toContain('기본 기준이 아니에요')
    expect(b).not.toContain('같아요')
  })
})

describe('장소 고르기', () => {
  it('요약은 사람·결제 모두 판정 난 곳만 분모로 센다(가장 최근 밤과 판정 0곳인 밤)', () => {
    const latest = data.places.flatMap(p => p.nights.map(n => n.date)).sort().at(-1)!
    const J = ['오름', '비슷', '내림']
    const text = (date: string) => {
      const nights = data.places.flatMap(p => p.nights.filter(n => n.date === date))
      const part = (label: string, key: 'population' | 'payment') => {
        const judged = nights.filter(n => J.includes(n.metrics[key].status))
        return judged.length ? `${label} 늘어난 곳 ${judged.filter(n => n.metrics[key].status === '오름').length}(비교할 수 있던 ${judged.length}곳 중)` : `${label}${label === '결제' ? '는' : '은'} 비교할 밤 부족`
      }
      return `${nights.length}곳 · ${part('사람','population')} · ${part('결제','payment')}`
    }
    const home = render('#/').replace(/<[^>]+>/g, '')
    expect(home).toContain('가장 최근 밤 · ')
    expect(home).toContain(text(latest))
    const first = data.places[0].nights.map(n => n.date).sort()[0]
    const old = render('#/?night=' + first.replaceAll('-', '')).replace(/<[^>]+>/g, '')
    expect(old).toContain('사람은 비교할 밤 부족')
    expect(old).toContain('결제는 비교할 밤 부족')
    expect(old).toContain(text(first))
  })

  it('밤마다 장소별 사람과 결제 방향을 판정 순서대로 표시한다', () => {
    const labels: Record<string,string> = {오름:'▲ 늘었어요', 비슷:'비슷', 내림:'▼ 줄었어요'}
    for (const {date} of data.places[0].nights) {
      const list = render('#/?night='+date.replaceAll('-', '')).split('<ul class="rows">').at(-1)!
      const cells = list.split('<span class="v">').slice(1)
      const expected = data.places.flatMap(p => p.nights.filter(n => n.date === date)
        .flatMap(n => [n.metrics.population.status, n.metrics.payment.status]))
      expect(cells.map(cell => cell.split('</a>')[0].match(/<small[^>]*>(.*?)<\/small>/)?.[1]))
        .toEqual(expected.map(status => labels[status]))
    }
  })
})

describe('첫 화면 다시 보는 밤', () => {
  const p = data.places.find(p => p.code === featured.code)!
  const n = p.nights.find(n => n.date === featured.date)!
  it('가장 최근 밤 첫 화면에 그 밤 숫자와 링크를 자료에서 읽어 보인다', () => {
    const html = render('#/')
    expect(html).toContain('다시 보는 밤 · 12월 12일 토요일')
    expect(html).toContain('앞선 같은 요일 밤 ' + n.metrics.population.nights + '번과 비교해 <b>' + n.metrics.population.ratio + '배</b>였어요')
    expect(html).toContain('행사 덕인지는 이 숫자만으로 알 수 없어요')
    expect(html).toContain('href="#/place/' + featured.code + '?night=20261212"')
    expect(html).toContain('href="#/?night=20261212"')
  })
  it('늦은 자료 알림이 카드보다 위에 있다', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2099-01-01T00:00:00Z'))
    const html = render('#/'); vi.useRealTimers()
    expect(html.indexOf('전날 밤 자료가 아직 안 들어왔어요')).toBeGreaterThan(-1)
    expect(html.indexOf('전날 밤 자료가 아직 안 들어왔어요')).toBeLessThan(html.indexOf('다시 보는 밤 · '))
  })
  it('다른 밤을 다시 볼 때는 띄우지 않는다', () => {
    expect(render('#/?night=20261212')).not.toContain('행사 덕인지는 이 숫자만으로 알 수 없어요')
  })
})

describe('첫 화면이 바로 답하는 것', () => {
  const html = render('#/')
  it('지도와 다른 점: 지난 값이 남지 않아 모은 날부터 비교', () => {
    const [, m, d] = data.meta.first.slice(0, 10).split('-').map(Number)
    expect(html).toContain('지난 값은 남기지 않아요. 그래서 ' + m + '월 ' + d + '일부터 30분마다 모아')
  })
  it('원인을 몰라도 정하는 것 세 가지와 가리는 방법', () => {
    expect(html).toContain('이 성적표로 정하는 것')
    expect(html.match(/<ul class="decide">(.*?)<\/ul>/)![1].match(/<li>/g)!.length).toBe(3)
    expect(html).toContain('행사 덕인지는 이 화면만으로 가릴 수 없어요')
  })
})

describe('첫 화면 빈 후보 칸과 옆 골목 입구', () => {
  const html = render('#/')
  it('후보가 한 번도 없었으면 모은 밤 수와 함께 그렇게 말한다', () => {
    const ever = data.places.some(p => p.nights.some(n => n.label === '사람만 온 밤(다음 행사 후보)'))
    if (!ever) expect(html).toContain('모은 ' + data.meta.nights + '밤 동안 기본 기준으로는 아직 없었어요')
  })
  it('옆 골목 버튼이 다시 보는 밤 카드보다 위에 있다', () => {
    expect(html.indexOf('행사 끝난 뒤 갈 만한 옆 골목 보기')).toBeLessThan(html.indexOf('다시 보는 밤 · '))
  })
})
