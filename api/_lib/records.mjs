import { tonightRows } from './intake.mjs'
import { createHmac } from 'node:crypto'
// 보낸 사람 열쇠: 원래 값(카톡 익명 키·브라우저 번호)을 비밀 값으로 섞어 16글자만 남긴다. 되돌릴 수 없다.
export const senderKey = s => createHmac('sha256', process.env.SENDER_SECRET || process.env.KAKAO_SKILL_TOKEN || 'golmok-sender').update(String(s)).digest('hex').slice(0, 16)
const pick = ({ date, place, kind, timeLabel, shops, evidence, role, received, status, ask }) =>
  ({ date, place, kind, timeLabel, shops, evidence, role, received, status, ask })
// 한 사람이 보낸 기록만(최근 20건). 열쇠를 아는 사람만 부를 수 있다.
export function mineOf(rows, who) {
  const mine = rows.filter(r => r.who === who)
  return { total: mine.length, recent: mine.slice(-20).reverse().map(pick) }
}
const filename = 'records.json'
// 1KB가 넘으면 압축되어 get()이 약한 ETag(W/"…")를 준다. put의 ifMatch는 강한 값만 받으므로 앞머리를 뗀다(12/19 저장 실패 원인).
export const strongEtag = etag => String(etag).replace(/^W\//, '')
export const blobStore = {
  async read() {
    const { get } = await import('@vercel/blob')
    const result = await get(filename, { access: 'private', useCache: false })
    if (!result) return { rows: [] }
    if (!result.blob.etag || !result.stream) throw new Error('기록 읽기 실패')
    const data = await new Response(result.stream).json()
    const { rows, ai } = Array.isArray(data) ? { rows: data } : data
    if (!Array.isArray(rows)) throw new Error('기록 형식 오류')
    return { rows, ai, etag: strongEtag(result.blob.etag) }
  },
  async write(rows, etag, ai) {
    const { put } = await import('@vercel/blob')
    await put(filename, JSON.stringify({ rows, ai }), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false,
      allowOverwrite: Boolean(etag), ifMatch: etag
    })
  }
}

export function summary(rows, stamp) {
  const today = rows.filter(row => row.received.startsWith(stamp.slice(0, 10))).length
  const recent = rows.slice(-20).reverse().map(({ date, place, kind, timeLabel, shops, evidence, role, received, status, ask }) =>
    ({ date, place, kind, timeLabel, shops, evidence, role, received, status, ask }))
  const tonight = tonightRows(rows, new Date(stamp.replace(' ', 'T')+'+09:00'))
    .map(({date,place,kind,timeLabel})=>({date,place,kind,timeLabel}))
  return { total: rows.length, today, recent, tonight, stats: stats(rows) }
}
// 운영자가 보는 묶음: 골목·한 일·처리 상태·되물은 말별 건수, 보낸 사람 수(열쇠는 내보내지 않음), 최근 7일 받은 건수.
export function stats(rows) {
  const count = key => Object.entries(rows.reduce((m, r) => { const k = key(r); if (k) m[k] = (m[k] ?? 0) + 1; return m }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 8)
  const days = [...new Set(rows.map(r => String(r.received).slice(0, 10)))].sort().slice(-7)
  return {
    byPlace: count(r => r.place ?? '골목 빈칸'),
    byKind: count(r => r.kind ?? '한 일 빈칸'),
    byStatus: count(r => r.status ?? '상태 없음'),
    byAsk: count(r => r.ask ?? null),
    senders: new Set(rows.map(r => r.who).filter(Boolean)).size,
    byDay: days.map(d => [d, rows.filter(r => String(r.received).startsWith(d)).length]),
  }
}

export function json(res, status, body, cache = 'no-store') {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', cache)
  res.end(JSON.stringify({
    api: 'golmok/v1',
    ...(status === 200 ? {
      rule: '채점 기준 v1', source: '시연 입력과 서울시 실시간 도시데이터',
      limit: '사람 수는 방문객 수와 다를 수 있고 결제는 한 카드사 건수입니다. 원인을 뜻하지 않습니다.'
    } : {}),
    ...body
  }))
}
export function fail(res, status, code, message) {
  return json(res, status, { error: { code, message } })
}
