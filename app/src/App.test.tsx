import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import data from './data/scorecard.json'
import { Screen, SlotTable, featured, isHomeLate, nightSentence, pctShort, percent, pctText, reportText, ruleBanner, scrollTarget, shortDay, weatherInfo } from './App'

describe('저장본 화면', () => {
  const place = data.places[0]
  it.each([
    ['#/', '골목 성적표'], ['#/place/' + place.code, place.name],
    ['#/guide', '방문객 안내'], ['#/about', '자료와 한계'],
  ])('%s 본문과 출처', (hash, title) => {
    const html = renderToStaticMarkup(<Screen hash={hash} />)
    expect(html).toContain(hash==='#/' ? '<h1>연락 한 통이면, 다음 날 아침 우리 골목 성적표가 옵니다.</h1>' : '<h1>' + title + '</h1>')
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
    const c = night.metrics.payment.count
    expect(home).toContain('결제 자료가 덜 들어와서 판단 보류(7번 중 '+(c === 0 ? '한 번도 안 옴' : c+'번만 옴')+')')
    const detail = render('#/place/'+p.code+query)
    for(const text of ['#/'+query,'결제 자료가 덜 들어와서 판단 보류','<svg','서울시 예보','성과 보고에 붙일 문장','이 골목의 밤들','값 없음','값이 그대로(갱신 안 됨)']) expect(detail).toContain(text)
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
    ['북창동 먹자골목', '20261212', '사람 늘었어요 · 결제 자료가 덜 들어와서 판단 보류(7번 중 3번만 옴)'],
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
    expect(html).toContain('앞선 같은 요일 밤 ' + n.metrics.population.nights + '번과 비교해 <b>' + pctText(n.metrics.population.ratio!, true) + '</b>(' + n.metrics.population.ratio + '배)')
    expect(html).toContain('행사 덕인지는 이 숫자만으로 알 수 없어요')
    expect(html).toContain('href="#/place/' + featured.code + '?night=20261212&amp;to=night"')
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
    expect(html).toContain('지난 밤을 다시 볼 수 없어요. 그래서 ' + m + '월 ' + d + '일부터 30분마다 모아')
  })
  it('서비스 한 문장과 로고가 먼저 나온다', () => {
    expect(html).toContain('연락 한 통이면, 다음 날 아침 우리 골목 성적표가 옵니다.')
    expect(html).toContain('alt="골목 성적표"')
    expect(html).not.toMatch(/5억 원|상권 매출 통계|기업·금융|시범 흐름 직접 해 보기/)
  })
  it('원인을 몰라도 정하는 것 세 가지와 가리는 방법', () => {
    expect(html).toContain('이 성적표로 정하는 일')
    expect(html.match(/<ul class="decide">(.*?)<\/ul>/)![1].match(/<li>/g)!.length).toBe(3)
    expect(html).toContain('행사 덕인지는 이 화면만으로 가릴 수 없어요')
  })
})

describe('첫 화면 빈 후보 칸과 주변 골목 입구', () => {
  const html = render('#/')
  it('후보가 한 번도 없었으면 모은 밤 수와 함께 그렇게 말한다', () => {
    const ever = data.places.some(p => p.nights.some(n => n.label === '사람만 온 밤(다음 행사 후보)'))
    if (!ever) expect(html).toContain('모은 ' + data.meta.nights + '밤 동안 기본 기준으로는 아직 없었어요')
  })
  it('다시 보는 밤은 유지하고 주변 골목 입구는 오늘 밤으로 옮긴다', () => {
    expect(html.indexOf('다시 보는 밤 · ')).toBeGreaterThan(-1)
    expect(html.indexOf('id="flow-title"')).toBeGreaterThan(-1)
    expect(html).not.toContain('href="#/guide')
  })
})

describe('오늘 밤 어디 갈까', () => {
  it('오늘 밤 메뉴 아래에서 주변 골목으로 이동한다', () => {
    const html = render('#/tonight')
    expect(html).toContain('href="#/tonight"')
    expect(html).toContain('href="#/guide">행사 끝난 뒤 갈 만한 주변 골목 보기')
    expect(html.indexOf('href="#/tonight"')).toBeLessThan(html.indexOf('행사 끝난 뒤 갈 만한 주변 골목 보기'))
  })
  it('24곳을 요일·시각과 함께, 출처 줄과 한계 문장과 함께 보인다', () => {
    const html = render('#/tonight')
    expect(html).toContain('<h1>오늘 밤 어디 갈까</h1>')
    expect(html).toContain(data.meta.citation)
    expect(html).toContain('오늘 밤 실제와 다를 수 있어요')
    expect((html.match(/<li>/g) ?? []).length).toBeGreaterThanOrEqual(data.places.length)
  })
})

it('다섯 단계의 순서와 링크와 상태가 정확하다', () => {
  const html = render('#/')
  const cards = [...html.matchAll(/class="flow-card" href="([^"]+)">([^<]+)<small>([^<]+)<\/small>/g)]
  expect(cards.map(m=>m.slice(1))).toEqual([
    ['#/hub','① 연락 한 통','구현 · 카톡·웹'], ['#/hub','② 중개 서버 정리','구현 · 규칙+AI'],
    ['#/data','③ 채점','구현'], ['#/?to=all-places','④ 다음 날 아침 성적표','구현 · 화면·카톡 버튼'], ['#/use','⑤ 쓰는 곳','구현']
  ])
  const order = ['alt="골목 성적표"', 'live-score', '어떻게 돌아가나', 'id="all-places"', '<footer'].map(x=>html.indexOf(x))
  expect(order[0]).toBeGreaterThan(0)
  expect(order).toEqual([...order].sort((a,b)=>a-b))
  expect(html.split('id="all-places"')[1].split('</ul>')[0].match(/class="row"/g)).toHaveLength(data.places.length)
})
it.each(['/', '/tonight','/guide','/place/'+data.places[0].code,'/hub','/data','/use'])('%s 메뉴와 현재 위치', path=>{
  const html=render('#'+path)
  const nav=html.split('<nav')[1].split('</nav>')[0]
  const active=path==='/data'?'/hub':path==='/guide'?'/tonight':path.startsWith('/place')?'/':path
  expect([...nav.matchAll(/href="#([^"]+)"[^>]*>([^<]+)/g)].map(m=>m.slice(1))).toEqual([
    ['/','성적표'], ['/tonight','오늘 밤'], ['/hub','운영실'], ['/use','자료 받기']
  ])
  expect(nav).toContain('href="#'+active+'" aria-current="page"')
  expect(html).not.toContain('이 주소의 화면을 찾지 못했어요')
  if(active==='/hub') expect(html).toContain('운영실: 받은 연락이 정리되는 곳 · 여기서 직접 한 줄 보내 볼 수 있어요')
})
it('옛 화면은 운영실로 바뀐다',()=>{
  expect(render('#/try')).toBe(render('#/hub'))
  expect(render('#/about')).toBe(render('#/data'))
})
it('실제 한 밤의 판정을 네 꼴로 제공한다',()=>{
  const html=render('#/use')
  for(const link of ['/api/now','/api/nights','/llms.txt','/today.md']) expect(html).toContain('href="'+link+'"')
  const p=data.places.find(p=>p.code===featured.code)!
  const n=p.nights.find(n=>n.date===featured.date)!
  const formats=[...html.matchAll(/<article>(.*?)<\/article>/g)]
  expect(formats).toHaveLength(4)
  for(const [row] of formats) {
    expect(row).toContain(p.name)
    expect(row).toContain(n.date)
    expect(row).toContain(String(n.metrics.population.ratio))
    expect(row).toContain('늘었어요')
  }
})

describe('성과 보고에 붙일 문장', () => {
  const p = data.places.find(p => p.code === featured.code)!
  const n = p.nights.find(n => n.date === featured.date)!
  it('화면 배수와 비교한 밤 수, 지표 한계, 출처·자료 받은 때를 자료에서 읽어 넣는다', () => {
    const text = reportText(p as never, n as never)
    expect(text).toContain('사람 수는 앞선 같은 요일 밤 ' + n.metrics.population.nights + '번과 비교해 ' + pctText(n.metrics.population.ratio!, true) + '(' + n.metrics.population.ratio + '배)')
    expect(text).toContain('카드 결제 건수는 앞선 같은 요일 밤 ' + n.metrics.payment.nights + '번과 비교해 ' + pctText(n.metrics.payment.ratio!, true) + '(' + n.metrics.payment.ratio + '배)')
    expect(text).toContain('매출액이 아니에요')
    expect(text).toContain('출처는 ' + data.meta.source + '이고')
    expect(text).toContain(data.meta.first + '부터 ' + data.meta.last + '까지')
    expect(text).toContain('행사 덕인지는 이 숫자만으로 알 수 없어요.')
    expect(text.split('\n')).toHaveLength(8)   // 12/17 날씨 맥락 줄 추가(출처 다음, «행사 덕인지» 앞)
    expect(text.split('\n')[6]).toMatch(/^그 밤 서울시 날씨 기록에는 /)
  })
  it('비율이 없는 밤은 화면과 같은 이유를 쓰고 «비교했어요»라고 하지 않는다', () => {
    const all = data.places.flatMap(q => q.nights.map(m => ({q, m})))
    const none = all.find(({m}) => m.metrics.population.ratio === null && m.metrics.payment.ratio === null)!
    const text = reportText(none.q as never, none.m as never)
    expect(text).toContain('사람 수는 비율을 내지 못했어요. ')
    expect(text).not.toContain('비교했어요')
    expect(text).not.toContain('번과 비교해')
    const half = all.find(({m}) => m.metrics.population.ratio !== null && m.metrics.payment.ratio === null)!
    const t2 = reportText(half.q as never, half.m as never)
    expect(t2).toContain('카드 결제 건수는 비율을 내지 못했어요. ')
    expect(t2).toContain('사람 수는 앞선 같은 요일 밤 ')
  })
  it('상세 화면에 문단과 복사 버튼이 보인다', () => {
    const html = render('#/place/' + p.code + '?night=' + featured.date.replaceAll('-', ''))
    expect(html).toContain('보고서에 붙일 문장 복사')
    expect(html).toContain('<blockquote class="report">')
  })
})

describe('방문객 안내 늦은 자료 경고', () => {
  const latestNight = data.places[0].nights[0].date
  const next = new Date(Date.parse(latestNight + 'T00:00:00Z') + 24 * 3600_000).toISOString().slice(0, 10)
  const at = (iso: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); const html = render('#/guide'); vi.useRealTimers(); return html }
  it('전날 밤 자료가 있으면 마지막 수집에서 몇 시간이 지나도 뜨지 않는다(예전 3시간 규칙이면 뜸)', () => {
    expect(at(next + 'T00:00:00Z')).not.toContain('새 자료가 한동안 안 들어왔어요')   // 서울 09:00
    expect(at(next + 'T14:00:00Z')).not.toContain('새 자료가 한동안 안 들어왔어요')   // 서울 23:00, 마지막 수집보다 3시간 넘게 뒤
  })
  it('다음 날 새벽 3시가 지나도 전날 밤 자료가 없으면 뜬다', () => {
    const after = new Date(Date.parse(next + 'T00:00:00Z') + 24 * 3600_000).toISOString().slice(0, 10)
    expect(at(after + 'T00:00:00Z')).toContain('새 자료가 한동안 안 들어왔어요')
  })
})

describe('방문객 안내 제목에 밤 날짜(지금 값으로 읽히지 않게)', () => {
  it('주변 골목 제목이 시각으로 시작하고 고른 밤 이름으로 끝난다', () => {
    const html = render('#/guide').replaceAll('<!-- -->', '')
    expect(html).toMatch(/\d\d:\d\d에 갈 만한 주변 골목 \d+곳 · \d+월 \d+일 [일월화수목금토]요일 밤 값/)
    expect(html).toContain('지금 값이 아니라 고른 밤 그 시각 값이에요')
    expect(html).toContain('대개 모두 “여유”라 결제 건수 순')   // 기본 행사장(광화문광장)은 주변 골목 3곳
  })
  it('지난 밤을 고르면 제목에 그 밤 이름(가장 최근 밤이 아니라)', () => {
    const html = render('#/guide?night=20261212').replaceAll('<!-- -->', '')
    expect(html).toContain('갈 만한 주변 골목')
    expect(html).toMatch(/주변 골목 \d+곳 · 12월 12일 토요일 밤 값/)
  })
  it('시민 화면 머리 글은 키가 없어도 맞는 말만', () => {
    expect(render('#/tonight')).toContain('지난 같은 요일 밤 모습</span>')
  })
})

describe('그 밤 날씨(서울시 기록) — 맥락만', () => {
  const p = data.places.find(x => x.code === 'POI009')!
  const n = p.nights.find(x => x.date === '2026-12-12')! as never
  it('12월 12일 광화문·덕수궁: 그 밤 비나 눈 없음, 사람 수 비교에 쓴 밤 2번 중 12월 5일 비', () => {
    const w = weatherInfo(p, n)!
    expect(w.tonight).toMatch(/^비나 눈 없음 · [\d.]+~[\d.]+°C$/)
    expect(w.before).toBe('사람 수 비교에 쓴 같은 요일 밤 2번 중 비나 눈이 온 밤 1번(12월 5일)')
    expect(reportText(p, n)).toContain('그 밤 서울시 날씨 기록에는 비나 눈이 없었어요. 기온은 2.6~3.2°C였어요. 사람 수 비교에 쓴 같은 요일 밤 2번 중 1번(12월 5일)은 비나 눈이 왔어요.')
    const html = render('#/place/POI009?night=20261212').replaceAll('<!-- -->', '')
    expect(html).toContain('사람 수 비교에 쓴 같은 요일 밤 2번 중 비나 눈이 온 밤 1번(12월 5일)')
    expect(html).toContain('늘고 줄어든 까닭을 말해 주지는 않아요')
  })
  it('사람 수 비율이 없는 밤에는 앞선 밤 날씨를 붙이지 않는다(«비교» 말 없음)', () => {
    const noRatio = data.places.flatMap(x => x.nights.map(m => [x, m] as const))
      .filter(([, m]) => m.metrics.population.ratio === null && (m as {weather?: unknown}).weather)
    expect(noRatio.length).toBeGreaterThan(0)
    for (const [x, m] of noRatio) {
      const w = weatherInfo(x, m as never)!
      expect(w.before).toBe('')
      expect(w.sentence).not.toMatch(/비교/)
      expect(reportText(x, m as never)).not.toMatch(/비교한|비교에 쓴/)
    }
  })
  it('앞선 밤은 사람 수 비교에 쓴 밤(compared)과 같다', () => {
    expect((n as unknown as {compared: string[]}).compared).toEqual(['2026-12-05', '2026-11-28'])
    // 결제 자료가 없는 곳도 사람 수 비율이 났으면 앞선 밤 수가 사람 수 쪽과 같아야 한다(결제 쪽 밤을 쓰면 여기서 걸린다).
    for (const x of data.places) for (const m of x.nights) {
      if (m.metrics.population.ratio === null) continue
      expect(((m as {compared?: string[]}).compared ?? []).length).toBe(m.metrics.population.nights)
    }
  })
  it('비 온 밤은 몇 번 중 몇 번인지', () => {
    const rainy = p.nights.find(x => x.date === '2026-12-05')! as never
    expect(weatherInfo(p, rainy)!.tonight).toMatch(/^30분마다 본 7번 중 6번 비나 눈/)
  })
})

describe('이 골목과 닿는 서울시 제도', () => {
  it('사당역 화면: 달빛상품권·도로점용 가이드라인, 출처 링크, 까닭 아님 안내', () => {
    const html = render('#/place/POI029?night=20261212').replaceAll('<!-- -->', '')
    expect(html).toContain('이 골목과 닿는 서울시 제도')
    expect(html).toContain('달빛상품권')
    expect(html.split('이 동네 달빛야장: 사당1동 먹자골목·사당오락 달빛야장').length - 1).toBe(1)   // 같은 까닭은 한 번만
    expect(html).toContain('href="https://www.ajunews.com/view/20261019103717094"')
    expect(html).toContain('제도가 이 골목 숫자를 바꿨다는 뜻은 아니에요')
    expect(html).toContain('발표·보도 때 내용이라 지금도 그대로인지는 출처에서 확인해 주세요')
    expect(html).toMatch(/target="_blank" rel="noopener noreferrer">출처 아주경제 · 2026-10-19 \(새 창\)</)
  })
  it('해당 제도가 없는 곳은 칸이 없다', () => {
    expect(render('#/place/POI119?night=20261212')).not.toContain('닿는 서울시 제도')
  })
  it('방문객 안내: 축제 손님을 골목으로', () => {
    const html = render('#/guide?night=20261212').replaceAll('<!-- -->', '')
    expect(html).toContain('행사와 닿는 서울시 제도')
    expect(html).toContain('축제 손님을 골목으로')
  })
})

describe('수치 표현 — 배수를 평소보다 몇 % 많은지 적은지로(12/17)', () => {
  it('화면 배수 자리를 따라가 %로 바꾼다', () => {
    expect(pctText(1.56)).toBe('56% 많아요')
    expect(pctText(1.56, true)).toBe('56% 많았어요')
    expect(pctText(0.8)).toBe('20% 적어요')
    expect(pctText(1)).toBe('평소와 같아요')
    expect(percent(1.198)).toBe(19.8)
    expect(percent(0.834)).toBe(16.6)
    expect(percent(1.07)).toBe(7)
    expect(pctShort(1.56)).toBe('+56%')
    expect(pctShort(0.834)).toBe('−16.6%')
    expect(pctShort(1)).toBe('0%')
  })
  it('모든 장소·밤에서 % 값이 판정 문턱과 어긋나지 않는다', () => {
    const [low, high] = data.meta.thresholds
    let checked = 0
    for (const p of data.places) for (const n of p.nights) for (const m of Object.values(n.metrics)) {
      if (m.ratio === null) continue
      const more = m.ratio > 1 ? percent(m.ratio) : -percent(m.ratio)
      if (m.status === '오름') expect(more).toBeGreaterThanOrEqual(Math.round((high - 1) * 100))
      // 화면 %는 반올림 값이라 내림 쪽 아래 끝(16.67%)은 소수 첫째 자리 내림(16.6)과 견준다
      if (m.status === '내림') expect(-more).toBeGreaterThanOrEqual(Math.floor((1 - low) * 1000) / 10)
      if (m.status === '비슷') { expect(more).toBeLessThan(Math.round((high - 1) * 100)); expect(-more).toBeLessThan((1 - low) * 100) }
      checked++
    }
    expect(checked).toBeGreaterThan(300)
  })
  it('기준 글은 %로 말하고 배수 기준 글은 남지 않는다', () => {
    const html = ['#/', '#/about', '#/place/' + data.places[0].code].map(h => renderToStaticMarkup(<Screen hash={h} />)).join('')
    expect(html).toContain('평소보다 20% 이상 많으면 늘었다고, 약 17% 이상 적으면 줄었다고 봐요.')
    expect(html).not.toMatch(/\d배 이상이면|배 이하면/)
  })
})

describe('화면이 바뀔 때 스크롤 자리(검토_첫인상_1217b 1·3번)', () => {
  it('다른 화면으로 가면 맨 위, 같은 화면에서 밤만 바꾸면 그대로', () => {
    expect(scrollTarget('/', '#/tonight')).toBe('top')
    expect(scrollTarget('/', '#/guide?night=20261212')).toBe('top')
    expect(scrollTarget('/guide', '#/guide?night=20261213')).toBe('stay')
    expect(scrollTarget(null, '')).toBe('top')
  })
  it('구청 입구 버튼은 보고 문장 칸으로 바로 간다', () => {
    expect(scrollTarget('/', '#/place/POI009?night=20261212&to=report')).toBe('report')
    const home = render('#/')
    const href = home.match(/href="([^"]*)"[^>]*>성과 보고에 쓸 한 줄 보기/)![1]
    expect(href).toContain('&amp;to=report')
    const [path, q] = href.replace('#', '').replaceAll('&amp;', '&').split('?')
    expect(render('#' + path + '?' + q)).toContain('<h2 id="report">성과 보고에 붙일 문장</h2>')
  })
})


// 12/17 디자인팀(1차 투표: 휴대폰 390×844에서 30초): 머리띠·한 줄 문장·자료 설명 위치·빈 후보 칸 위치
describe('1차 투표 첫 화면', () => {
  const latest = data.places.flatMap(p => p.nights.map(n => n.date)).sort().at(-1)!
  const statusesOf = (date: string) => data.places.flatMap(p => p.nights.filter(n => n.date === date))
    .map(n => ({population: n.metrics.population.status, payment: n.metrics.payment.status}))
  const recapOf = (html: string) => html.match(/<section class="recap">(.*?)<\/section>/)![1]

  it('첫 화면에는 머리띠(제목·부제)를 그리지 않아 제목이 한 번만 나온다', () => {
    for (const hash of ['#/', '#/?night=20261212']) {
      const html = render(hash)
      expect(html).not.toContain('<header')
      // 12/18: 맨 위 이야기 그림 가운데 “골목 성적표”(그림 안 이름)는 빼고 센다. 제목(h1)은 한 번
      expect(html.replace(/<section class="story".*?<\/section>/, '').match(/alt="골목 성적표"/g)!.length).toBe(1)
      expect(html.match(/<h1>[^<]+<\/h1>/g)!.length).toBe(1)
      expect(html).not.toContain('골목에 사람과 결제가 늘었나 줄었나')
    }
  })
  it('다른 화면의 머리띠(‹ 목록·부제)는 그대로', () => {
    const p = data.places[0]
    const html = render('#/place/' + p.code)
    expect(html).toContain('<header class="top">')
    expect(html).toContain('‹ 목록')
    expect(html).toContain(p.name)
    expect(render('#/?night=19000101')).toContain('<header class="top">')
  })

  it('한 줄 문장은 장소별 판정(오름·비슷·내림)을 세어 절반 넘는 쪽만 말한다', () => {
    const s = (population: string, payment: string) => ({population, payment})
    expect(nightSentence('2026-12-16', [s('비슷','비슷'), s('비슷','오름'), s('오름','비슷')]))
      .toBe('12/16(수) 밤, 사람도 결제도 대체로 평소와 비슷했어요')
    expect(nightSentence('2026-12-15', [s('비슷','오름'), s('비슷','오름'), s('비슷','비슷')]))
      .toBe('12/15(화) 밤, 사람은 대체로 평소와 비슷했고, 결제는 대체로 평소보다 늘었어요')
    expect(nightSentence('2026-12-15', [s('내림','결제 자료 없음'), s('내림','비교할 밤 부족')]))
      .toBe('12/15(화) 밤, 사람은 대체로 평소보다 줄었어요')
    // 판정 안 난 곳은 분모에서 뺀다(화면 요약 줄과 같은 분모)
    expect(nightSentence('2026-12-15', [s('비교할 밤 부족','오름'), s('비교할 밤 부족','오름'), s('비교할 밤 부족','비슷')]))
      .toBe('12/15(화) 밤, 결제는 대체로 평소보다 늘었어요')
    // 절반 딱 맞음·판정 0곳은 문장 없음(숫자만)
    expect(nightSentence('2026-12-15', [s('오름','오름'), s('비슷','비슷')])).toBeNull()
    expect(nightSentence('2026-11-24', [s('비교할 밤 부족','결제 자료 없음')])).toBeNull()
  })
  it('가장 최근 밤 첫 카드: 자료에서 센 문장 → 굵지 않은 숫자 줄 → 평소 정의', () => {
    const recap = recapOf(render('#/'))
    const sentence = nightSentence(latest, statusesOf(latest))!
    expect(sentence.startsWith(shortDay(latest) + ' 밤, ')).toBe(true)
    expect(recap).toContain('<p class="night-sentence">' + sentence + '</p>')
    expect(recap).not.toContain('<b>')
    const at = (t: string) => recap.indexOf(t)
    expect(at('night-sentence')).toBeLessThan(at('가장 최근 밤 · '))
    expect(at('가장 최근 밤 · ')).toBeLessThan(at('평소는'))
  })
  it('판정이 하나도 안 난 밤은 문장 없이 날짜와 숫자 줄만', () => {
    const first = data.places[0].nights.map(n => n.date).sort()[0]
    expect(nightSentence(first, statusesOf(first))).toBeNull()
    const recap = recapOf(render('#/?night=' + first.replaceAll('-', ''))).replace(/<[^>]+>/g, '')
    expect(recap).toContain('다시 보는 밤 · ' + new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long',timeZone:'UTC'}).format(new Date(first)) + ' ·')
  })
  it('자료 설명(지난 값은 남기지 않아요)은 첫 카드 밖, 단계 카드 아래', () => {
    const html = render('#/')
    expect(recapOf(html)).not.toContain('지난 밤을 다시 볼 수 없어요')
    expect(html.indexOf('id="flow-title"')).toBeGreaterThan(-1)
    expect(html.indexOf('지난 밤을 다시 볼 수 없어요')).toBeGreaterThan(html.indexOf('id="flow-title"'))
  })
  it('후보 칸이 비었으면 24곳 목록 아래에 그대로 보인다(숨기지 않음)', () => {
    const html = render('#/')
    const ever = data.places.some(p => p.nights.some(n => n.label === '사람만 온 밤(다음 행사 후보)'))
    if (ever) return
    const at = (t: string) => html.indexOf(t)
    expect(at('사람은 늘었는데 결제는 늘지 않은 곳')).toBeGreaterThan(-1)
    expect(at('사람은 늘었는데 결제는 늘지 않은 곳')).toBeGreaterThan(at('id="all-places"'))
    expect(at('사람은 늘었는데 결제는 늘지 않은 곳')).toBeGreaterThan(html.lastIndexOf('<ul class="rows">'))
  })
  it('후보가 한 곳이라도 있으면 지금 자리(목록 위)에 두고 그 곳을 보인다', async () => {
    vi.resetModules()
    vi.doMock('./data/scorecard.json', async () => {
      const real = await vi.importActual<{default: typeof data}>('./data/scorecard.json')
      const copy = structuredClone(real.default)
      const night = copy.places[0].nights[0]
      night.label = '사람만 온 밤(다음 행사 후보)'
      return {default: copy}
    })
    try {
      const {Screen: Mocked} = await import('./App')
      const html = renderToStaticMarkup(<Mocked hash="#/"/>)
      const at = (t: string) => html.indexOf(t)
      expect(at('사람은 늘었는데 결제는 늘지 않은 곳')).toBeGreaterThan(-1)
      expect(at('사람은 늘었는데 결제는 늘지 않은 곳')).toBeLessThan(at('id="all-places"'))
      const panel = html.split('사람은 늘었는데 결제는 늘지 않은 곳')[1].split('</section>')[0]
      expect(panel).toContain(data.places[0].name)
    } finally {
      vi.doUnmock('./data/scorecard.json')
      vi.resetModules()
    }
  })
})

describe('첫 화면 지도 해설', () => {
  const latest = data.places[0].nights[0].date
  const q = '?night=' + latest.replaceAll('-', '')
  const html = render('#/')
  const map = html.split('class="night-map"')[1].split('</svg>')[0]
  const dots = [...map.matchAll(/<g class="dot dot-(up|same|down|hold)" data-code="([^"]+)"/g)]
  it('고른 밤 24곳을 점으로, 머리 바로 아래에', () => {
    expect(dots).toHaveLength(data.places.length)
    expect(dots).toHaveLength(24)
    expect(html.indexOf('id="flow-title"')).toBeGreaterThan(-1)
    expect(html.indexOf('id="flow-title"')).toBeLessThan(html.indexOf('지도 해설'))
    expect(html).toContain('테두리 진함 = 결제도 같이 늘어남')
  })
  it('점 색은 그 밤 사람 판정 그대로', () => {
    for (const [, state, code] of dots) {
      const p = data.places.find(p => p.code === code)!
      const s = p.nights[0].metrics.population.status
      expect(state, p.name).toBe(s === '오름' ? 'up' : s === '비슷' ? 'same' : s === '내림' ? 'down' : 'hold')
    }
  })
  it('점은 보기만 하고, 장소는 아래 목록 줄에서 연다', () => {
    expect(map).not.toContain('<a ')
    for (const [, , code] of dots) expect(html).toContain('<a class="row" href="#/place/' + code + q)
    expect(new Set(dots.map(d => d[2])).size).toBe(24)
  })
  it('지난 밤을 고르면 그 밤 지도와 해설', () => {
    const older = data.places[0].nights[1].date
    const h = render('#/?night=' + older.replaceAll('-', ''))
    expect(h).toContain(Number(older.slice(5, 7)) + '월 ' + Number(older.slice(8)) + '일(')
    expect(h).toContain('#/place/' + data.places[0].code + '?night=' + older.replaceAll('-', ''))
  })
})

import { LiveScores } from './App'
it('실시간 값 실패와 로딩을 구분한다', () => {
  expect(renderToStaticMarkup(<LiveScores state={{state:'fail'}}/>)).toContain('지금 값을 받지 못했어요')
  expect(renderToStaticMarkup(<LiveScores state={{state:'loading'}}/>)).toContain('지금 값을 받고 있어요')
})
it('첫 화면에 받은 장소만 집계하고 나머지는 누락을 알린다', () => {
  const time = '2026-12-24 22:30'
  const people = {time, min:0, max:0, level:null, forecast:[]}
  const live = {fetchedAt:time, source:'서울시', places:{[data.places[0].code]:{people,commerce:null}}}
  const html = renderToStaticMarkup(<LiveScores state={{state:'ok',live}} now={new Date('2026-12-24T22:30+09:00')}/>)
  expect(html).toContain('서울시 기준 · 지금 22:30 · 24곳 중 평소보다 붐비는 곳 0 · 비슷 0 · 줄었음 1')
  expect(html).toContain('지금 값을 받지 못했어요 23곳')
})

it('같은 시각의 평소 대비 배수가 큰 세 곳만 순서대로 표시한다', () => {
  const time = '2026-12-24 22:30'
  const sample = data.places.slice(0,4)
  const places = Object.fromEntries(sample.map((p,i)=>{
    const values = p.nights.filter(n=>new Date(n.date).getUTCDay()===4)
      .map(n=>n.slots.find(s=>s.time==='22:30')?.population)
      .filter((v):v is number=>typeof v==='number').slice(0,3).sort((a,b)=>a-b)
    const base = values.length===3 ? values[1] : (values[0]+values[1])/2
    const value = base*(i+1)
    return [p.code,{people:{time,min:value,max:value,level:null,forecast:[]},commerce:null}]
  }))
  const live = {fetchedAt:time,source:'서울시',places}
  const html = renderToStaticMarkup(<LiveScores state={{state:'ok',live}} now={new Date('2026-12-24T22:30+09:00')}/>)
  expect(html).toContain('평소보다 붐비는 곳 3 · 비슷 1 · 줄었음 0')
  expect(html).toContain(sample[3].name+' 4.00배 · '+sample[2].name+' 3.00배 · '+sample[1].name+' 2.00배</p>')
  expect(html).not.toContain(sample[0].name+' 1.00배')
})

it('관측 주기와 먼저 보내 주기는 계획임을 밝힌다', () => {
  expect(render('#/')).toContain('한 카드사 결제 건수는 30분마다 그 순간의 숫자를 받아 둔 거라, 하루치를 모아 다음 날 아침에 비교해요')
  expect(render('#/')).toContain('먼저 보내 주기는 계획')
  expect(render('#/')).toContain('카톡 채널 열고 한 줄 보내기')
})

it('모든 화면 아래에 서울특별시 공공데이터 사용 표시(열린데이터광장 약관 제10조)', () => {
  for (const h of ['#/', '#/tonight', '#/use', '#/data', '#/hub']) expect(render(h)).toContain('“서울특별시 공공데이터”')
})
