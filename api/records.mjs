import { seoulStamp } from './_lib/intake.mjs'
import { blobStore, fail, json, summary, mineOf } from './_lib/records.mjs'

export function createRecords(store = blobStore, now = Date.now) {
  let memo, inflight
  return async function records(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return fail(res, 405, 'method', 'GET으로만 요청해 주세요.')
    }
    const who = new URL(req.url ?? '/', 'http://x').searchParams.get('who')
    if (who !== null) {
      if (!/^[0-9a-f]{16}$/.test(who)) return fail(res, 400, 'bad_input', '열쇠 형식을 확인해 주세요.')
      try {
        const { rows } = await store.read()
        return json(res, 200, { kind: 'mine', ...mineOf(rows, who) }, 'private, no-store')
      } catch { return fail(res, 502, 'upstream', '기록을 불러오지 못했어요.') }
    }
    const at = now()
    const stamp = seoulStamp(new Date(at))
    try {
      if (!memo || at - memo.at >= 10000 || memo.day !== stamp.slice(0, 10)) {
        inflight ??= store.read().then(({ rows }) => {
          memo = { at, day: stamp.slice(0, 10), data: summary(rows, stamp) }
        }).finally(() => { inflight = null })
        await inflight
      }
      return json(res, 200, { kind: 'records', ...memo.data }, 'public, s-maxage=10')
    } catch {
      return fail(res, 502, 'upstream', '기록을 불러오지 못했어요.')
    }
  }
}
export default createRecords()
