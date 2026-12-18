// 카카오톡 채널 챗봇(카카오 i 오픈빌더 스킬) 연결부.
// 채널 챗봇의 스킬 주소를 https://golmok-scorecard.vercel.app/api/kakao 로 등록하면,
// 사장님이 채널에 보낸 말(userRequest.utterance)을 /api/intake와 같은 처리로 넘기고
// 답장을 스킬 응답 v2.0(simpleText)으로 돌려준다. 원문은 저장하지 않는다(intake와 같음).
// 오픈빌더 스킬 응답 제한 시간이 짧아 AI 보조는 2초까지만 기다린다.
// KAKAO_SKILL_TOKEN 환경 변수가 없으면 꺼져 있다(503). 있으면 스킬 헤더 x-skill-token이 같아야 받는다(본문의 사용자 id는 위조될 수 있어 토큰으로만 막는다).
import { timingSafeEqual } from 'node:crypto'
import { createIntake } from './intake.mjs'
import { mediaOf, describeImage, mediaReply } from './_lib/media.mjs'
import { senderKey } from './_lib/records.mjs'

const MAX = 1000
const SITE = 'https://golmok-scorecard.vercel.app'
// 상담 카톡처럼 누르면 바로 답이 나오는 버튼(바로가기 답장). 누르면 그 글자가 다시 이 연결부로 온다.
export const QUICK = ['보내는 법', '어젯밤 성적표', '내 기록']
export function kakaoText(text) {
  const t = [...String(text)]
  return { version: '2.0', template: {
    outputs: [{ simpleText: { text: t.length > MAX ? t.slice(0, MAX - 1).join('') + '…' : t.join('') } }],
    quickReplies: QUICK.map(label => ({ label, action: 'message', messageText: label }))
  } }
}
export const HOWTO = '골목 성적표예요. 어젯밤 우리 골목에서 무엇을 해 봤는지 한 줄 보내 주시면, 그 밤 사람·결제가 평소 같은 요일보다 늘었는지 줄었는지(서울시 자료)와 나란히 기록해 드려요.\n\n' +
  '세 가지만 들어가면 돼요: 어느 골목 · 어느 밤 · 무엇을 했나\n' +
  '예시) 잠실역, 어제 밤 11시까지 버스킹 공연했어요\n' +
  '예시) 성수 카페거리, 어제 저녁 할인 쿠폰 돌렸어요. 가게 3곳이 같이 했어요\n' +
  '(같이 한 가게 수는 아시면 적어 주세요. 몰라도 돼요.)\n\n' +
  '사진도 보내실 수 있어요. 사진은 무엇을 준비했는지 참고로만 읽고, 원본도 읽은 내용도 저장하지 않아요. 전화번호·이름 같은 개인정보는 적지 마세요.\n\n' +
  `골목 이름만 보내면 어젯밤 그 골목 성적표를 알려 드려요. 전체 화면: ${SITE}`
// 어젯밤 성적표는 배포 때 만드는 /today.md에서 읽는다(사이트와 같은 글, 제목에 날짜가 붙음).
export async function lastNight(fetcher = fetch, place) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)
  try {
    const r = await fetcher(`${SITE}/today.md`, { signal: controller.signal })
    if (!r.ok) return null
    const md = await r.text()
    const title = (md.match(/^# (.+)$/m)?.[1] ?? '').replace(/^골목 성적표 — /, '')
    if (place) {
      const line = md.split('\n').find(l => l.startsWith(`- ${place} — `))
      return line ? `${title} ${line.slice(2)}\n\n사람은 서울시 추정 인구, 결제는 한 카드사 건수예요. 원인을 뜻하지는 않아요.` : null
    }
    const lead = md.split('\n## ')[0].split('\n').slice(1).join('\n').trim()
    return `${title}\n\n${lead}\n\n골목 이름을 보내면 그 골목 줄만 알려 드려요. 전체: ${SITE}`
  } catch { return null } finally { clearTimeout(timer) }
}
export async function myRecords(fetcher, who) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2000)
  try {
    const r = await fetcher(`${SITE}/api/records?who=${who}`, { signal: controller.signal })
    if (!r.ok) return null
    const d = await r.json()
    return d?.kind === 'mine' ? d : null
  } catch { return null } finally { clearTimeout(timer) }
}
export const PLACES = ['가로수길','건대입구역','광화문·덕수궁','광화문광장','남산공원','동대문 관광특구','동대문역','뚝섬역','뚝섬한강공원','명동 관광특구','반포한강공원','북창동 먹자골목','사당역','성수카페거리','여의도한강공원','이태원 관광특구','잠실 관광특구','잠실롯데타워·석촌호수','잠실새내역','잠실역','잠실종합운동장','창동 신경제 중심지','홍대 관광특구','DDP(동대문디자인플라자)']

export function createKakao(intake = createIntake(undefined, undefined, undefined, 2500), token = process.env.KAKAO_SKILL_TOKEN, describe = describeImage, fetcher = fetch) {
  const mediaHits = new Map(), mediaDay = { day: '', count: 0 }
  return async function kakao(req, res) {
    const send = body => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(body))
    }
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('Allow', 'POST')
      return res.end()
    }
    if (!token) {
      res.statusCode = 503
      return res.end()
    }
    const got = Buffer.from(String(req.headers['x-skill-token'] ?? ''))
    const want = Buffer.from(token)
    if (got.length !== want.length || !timingSafeEqual(got, want)) {
      res.statusCode = 403
      return res.end()
    }
    let body = req.body
    try { if (typeof body === 'string') body = JSON.parse(body) } catch { body = null }
    // 사진·영상: 카카오 파일 주소로 온다. 사진은 무엇을 준비했는지만 읽고 원본은 버린다(_lib/media.mjs).
    const media = mediaOf(body)
    if (media) {
      // 사진도 글과 같은 횟수 제한: 채널 사용자별 1분 5건, 이 서버 하루 300장까지만 AI로 읽는다.
      const who = String(body?.userRequest?.user?.id ?? 'unknown').slice(0, 80)
      const at = Date.now(), day = new Date(at + 9 * 3600e3).toISOString().slice(0, 10)
      const times = (mediaHits.get(who) ?? []).filter(x => x > at - 60000)
      if (times.length >= 5) return send(kakaoText('1분에 5건까지 보낼 수 있어요. 잠시 뒤 다시 보내 주세요.'))
      mediaHits.set(who, [...times, at])
      if (mediaDay.day !== day) { mediaDay.day = day; mediaDay.count = 0 }
      const read = media.type === 'image' && mediaDay.count < 300
      if (read) mediaDay.count++
      return send(kakaoText(mediaReply(media.type, read ? await describe(media.url) : null)))
    }
    const utterance = body?.userRequest?.utterance
    const said = typeof utterance === 'string' ? utterance.trim() : ''
    if (['보내는 법', '처음', '시작', '도움말', '안녕', '안녕하세요'].includes(said)) return send(kakaoText(HOWTO))
    if (said === '어젯밤 성적표' || PLACES.includes(said))
      return send(kakaoText(await lastNight(fetcher, said === '어젯밤 성적표' ? undefined : said) ?? `지금은 성적표를 못 읽었어요. ${SITE} 에서 보실 수 있어요.`))
    const id = body?.userRequest?.user?.id
    const user = id ? String(id).slice(0, 80) : null
    if (said === '내 기록') {
      if (!user) return send(kakaoText('카톡 사용자 정보를 받지 못해 내 기록을 찾을 수 없어요.'))
      const who = senderKey('kakao:' + user)
      const link = `${SITE}/#/hub?me=${who}`
      const mine = await myRecords(fetcher, who)
      if (!mine) return send(kakaoText(`지금은 기록을 못 읽었어요. 내 기록 화면: ${link}`))
      const lines = mine.recent.slice(0, 5).map(r => `· ${r.date ?? '날짜 빈칸'} ${r.place ?? '골목 빈칸'} ${r.kind ?? ''} ${r.timeLabel ?? ''} — ${r.status}`)
      return send(kakaoText(mine.total ? `보내신 기록 ${mine.total}건(최근 5건)\n${lines.join('\n')}\n\n이 링크는 보내신 분만 쓰세요: ${link}` : `아직 쌓인 기록이 없어요. 어젯밤 한 일을 한 줄 보내 주세요.\n내 기록 화면: ${link}`))
    }
    if (typeof utterance !== 'string' || !utterance.trim())
      return send(kakaoText('어느 골목에서, 어느 밤에, 무엇을 하셨는지 한 줄로 보내 주세요.'))
    let result
    await intake({
      method: 'POST', kakaoUser: user ?? undefined,
      // 카카오 서버는 늘 같은 곳에서 부르므로 횟수 막기는 채널 사용자별로 센다.
      headers: { 'content-type': 'application/json', host: req.headers.host, 'x-vercel-forwarded-for': 'kakao:' + (user ?? 'unknown') },
      body: { text: utterance, role: '사장님' },
    }, { statusCode: 200, setHeader() {}, end(s) { result = { status: this.statusCode, ...JSON.parse(s) } } })
    if (!result || result.error) return send(kakaoText(result?.error?.message ?? '지금은 받지 못했어요. 잠시 뒤 다시 보내 주세요.'))
    // 카톡 답장에서는 기술 말 대신 쉬운 말로(실패는 숨기지 않음).
    const notice = result.notice?.replace('AI 해석 실패 — 규칙으로만 읽었어요', '자동 해석이 제때 끝나지 않아 기본 규칙으로만 읽었어요.')
    const tail = [notice, result.saved ? '기록에 쌓였어요.' : result.reason].filter(Boolean).join(' ')
    return send(kakaoText(result.reply + (tail ? '\n\n' + tail : '')))
  }
}
export default createKakao()
