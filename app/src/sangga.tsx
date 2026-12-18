import sangga from './data/sangga.json'
import sangkwon from './data/sangkwon.json'

// 12/18 밤 팀 “넣을 수 있는 건 열심히 넣어야지”: 공공데이터포털 상가(상권)정보로 그 골목 가게 구성을 실제 숫자로.
// 만든 법: prep에서 서울 파일 55만여 행을 읽어 장소 좌표 반경 300m 안 업소를 셈(app/src/data/sangga.json).
type Row = {all: number; food: number; byFood: Record<string, number>; byMajor: Record<string, number>}
const places = sangga.places as Record<string, Row>
export const foodLabel = (k: string) => k.trim() === '비알코올' ? '카페·음료' : k.trim()

export function Sangga({code}: {code: string}) {
  const row = places[code]
  if (!row) return null
  const food = Object.entries(row.byFood).slice(0, 5)
  const bar = Math.max(1, ...food.map(([, n]) => n))
  return <section className="panel stack sangga" aria-labelledby={'sangga-' + code}>
    <h2 id={'sangga-' + code}>이 골목 가게 구성</h2>
    <p>장소 가운데에서 반경 {sangga.radius_m}m 안 업소 <b>{row.all.toLocaleString('ko-KR')}곳</b>, 그중 음식점 <b>{row.food.toLocaleString('ko-KR')}곳</b>.</p>
    {food.length > 0 && <ul className="sangga-bars">{food.map(([k, n]) =>
      <li key={k}><span>{foodLabel(k)}</span><i style={{width: (n / bar * 100) + '%'}}/><b>{n}곳</b></li>)}</ul>}
    <p className="note">출처 {sangga.source}. {sangga.note}</p>
  </section>
}

// 서울시 상권분석서비스(추정매출-상권·점포-상권). srv1에서 받아 가까운 상권(500m 안 최대 3곳, 없으면 가장 가까운 곳)을 묶음 — prep/sangkwon_*_srv1.py.
type Q = Record<string, number> & {nightTop?: [string, number][]}
type SK = {areas: {code: string; name: string; kind: string; m: number}[]; sales: Record<string, Q>; stores: Record<string, number>}
const SK_PLACES = sangkwon.places as unknown as Record<string, SK>
export const qName = (yq: string) => `${yq.slice(0, 4)}년 ${yq.slice(4)}분기`
export function nightShare(q: Q) {
  const all = q.THSMON_SELNG_AMT || 0
  return all ? Math.round(((q.TMZON_21_24_SELNG_AMT || 0) + (q.TMZON_00_06_SELNG_AMT || 0)) / all * 1000) / 10 : null
}

/** 서울시 상권분석서비스는 상권(골목상권·발달상권·전통시장·관광특구) 구역별로만 매출을 추정한다. 공원·경기장처럼 구역 밖인 곳은 가장 가까운 구역과 거리를 알려 준다. */
export function farText(near?: {name: string; kind: string; m: number}) {
  const where = near ? ` 가장 가까운 구역은 “${near.name}”(${near.kind}, ${near.m.toLocaleString('ko-KR')}m)이에요.` : ''
  return `가게가 없다는 뜻은 아니에요. 서울시는 정해 둔 상권 구역별로만 밤 매출을 추정하는데, 이곳은 그 구역 밖이에요.${where} 너무 멀어서 이곳 값으로 보여 주지 않아요.`
}

export function SangkwonSales({code}: {code: string}) {
  const row = SK_PLACES[code]
  if (!row) return null
  if (!row.areas.some(a => a.m <= 500)) {
    const near = [...row.areas].sort((a, b) => a.m - b.m)[0]
    return <p className="note">{farText(near)}</p>
  }
  const quarters = sangkwon.quarters.filter(q => row.sales[q])
  const last = quarters.at(-1)
  if (!last) return null
  const shares = quarters.map(q => [q, nightShare(row.sales[q])] as const)
  const top = (row.sales[last].nightTop || []).filter(([, v]) => v > 0).slice(0, 3)
  return <section className="panel stack sangkwon" aria-labelledby={'sk-' + code}>
    <h2 id={'sk-' + code}>근처 상권 밤 장사 비중 (서울시 추정매출)</h2>
    <p>가까운 상권: {row.areas.map(a => `${a.name}(${a.m}m)`).join(', ')}</p>
    <p>{qName(last)}, 이 골목 매출의 <b>{nightShare(row.sales[last])}%가 밤 9시 이후</b>에 나왔어요(새벽 6시까지).</p>
    <ul className="sangga-bars">{shares.map(([q, v]) =>
      <li key={q}><span>{qName(q)}</span><i style={{width: Math.min(100, (v ?? 0) * 2) + '%'}}/><b>{v ?? '—'}%</b></li>)}</ul>
    {top.length > 0 && <p>밤 매출이 큰 업종: {top.map(([n]) => n).join(' · ')}</p>}
    <p>점포 수: {quarters.map(q => `${qName(q)} ${(row.stores[q] ?? 0).toLocaleString('ko-KR')}곳`).join(' → ')}</p>
    <p className="note">가까운 상권 {row.areas.length}곳을 더한 값이라 위 업소 수와 셈 범위가 달라요. 상권끼리 겹치면 같은 가게가 두 번 셀 수 있어요.</p>
    <p className="note">출처 {sangkwon.source}. 서울시가 추정한 매출이고 석 달에 한 번 나와요. 12월 18일 현재 {qName(last)}(6월)까지만 나와 있어요(열린데이터광장 API로 확인). 원인은 말하지 않아요.</p>
  </section>
}
