/** 지표 판정 글(화면 S-002·S-001과 today.md가 함께 쓴다, 12/18 change-verifier: 글을 한 곳에서 만든다). 틀은 자료의 meta.labels. */
export type VerdictMetric = { status: string; count: number }
export function verdictText(metric: VerdictMetric, name: string, labels: Record<string, string>) {
  if (metric.status.startsWith('판단 보류')) {
    const text = labels['판단 보류'].replace('{지표}', name).replace('{횟수}', String(metric.count))
    return metric.count === 0 ? text.replace(/7번 중 0번만 옴/, '7번 중 한 번도 안 옴') : text
  }
  if (metric.status === '결제 자료 없음') return metric.status
  return name + ' ' + (labels[metric.status] ?? metric.status)
}
