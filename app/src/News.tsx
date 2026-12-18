import { useRef, useState } from 'react'
import { type RecordsData, tonightRows, type RecordRow } from './intake'

const footer = '시연 입력 · 광고 아님'

export function promotions(row: RecordRow) {
  const line = `${row.date} 밤 · ${row.place} · ${row.kind} · ${row.timeLabel}`
  return {
    인스타그램: `${line}\n#${row.place?.replace(/[^가-힣a-zA-Z0-9]/g,'')} #골목소식\n${footer}`,
    '네이버 플레이스': `골목 소식을 전합니다.\n${line}\n${footer}`,
    페이스북: `${line} · ${footer}`,
    틱톡: `${line} #오늘밤 · ${footer}`,
  }
}

export function Promotion({row}: {row:RecordRow}) {
  const svg = useRef<SVGSVGElement>(null)
  const [message, setMessage] = useState('')
  async function save() {
    try {
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg.current!))
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1080
      canvas.getContext('2d')!.drawImage(image,0,0,1080,1080)
      const link = document.createElement('a')
      link.href = canvas.toDataURL('image/png')
      link.download = '골목소식.png'
      link.click()
    } catch { setMessage('카드 저장에 실패했어요.') }
  }
  async function copy(channel:string, post:string) {
    try {
      await navigator.clipboard.writeText(post)
      setMessage(channel+' 글을 복사했어요.')
    } catch { setMessage('글을 선택해 직접 복사해 주세요.') }
  }
  if (row.ask || !row.place || !row.date || !row.kind || !row.timeLabel) return null
  return <section className="panel stack">
    <h2>홍보 글 받기</h2>
    <p>올리는 건 사장님이 직접, 자동 게시는 계획</p>
    <div className="hub-uses">
      {Object.entries(promotions(row)).map(([name,post])=><article key={name} className="hub-use">
        <h3>{name}</h3>
        <p style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{post}</p>
        <button className="btn" onClick={()=>copy(name,post)}>{name} 복사</button>
      </article>)}
    </div>
    <svg ref={svg} width="540" height="540" viewBox="0 0 540 540" style={{maxWidth:'100%',height:'auto'}} role="img" aria-label="골목 소식 카드">
      <rect width="540" height="540" fill="#1b2f57"/>
      <g fill="white" fontFamily="sans-serif">
        <g transform="translate(30 28)" fill="none" strokeWidth="3">
          <circle cx="32" cy="23" r="14" stroke="#7ea3e0"/>
          <circle cx="22" cy="41" r="14" stroke="#e8a75c"/>
          <circle cx="42" cy="41" r="14" stroke="#7cc497"/>
          <circle cx="32" cy="35" r="6" stroke="white" fill="#1b2f57"/>
        </g>
        <text x="100" y="69" fontSize="24">골목 성적표</text>
        <text x="40" y="168" fontSize="26" fill="#ffd497">{row.date} 밤</text>
        <text x="40" y="246" fontSize={row.place.length>10?32:42} fontWeight="bold">{row.place}</text>
        <text x="40" y="324" fontSize="52" fontWeight="bold">{row.kind}</text>
        <text x="40" y="400" fontSize="48" fill="#ffd497">{row.timeLabel}</text>
        <text x="40" y="492" fontSize="22">{footer}</text>
      </g>
    </svg>
    <button className="btn" onClick={save}>카드 PNG 저장</button>
    <span role="status">{message}</span>
    <p className="note">{footer}</p>
  </section>
}

export function TonightNews({records}: {records?: RecordsData}) {
  const rows = tonightRows(records?.tonight ?? records?.recent ?? [])
  return <section className="panel stack">
    <h2>운영실 시험 입력 · 누구나 보낼 수 있고 상인회가 확인한 소식이 아니에요</h2>
    {rows.map((r,i)=><p key={i}><strong>{r.place}</strong> · {r.kind} · {r.timeLabel}</p>)}
  </section>
}
