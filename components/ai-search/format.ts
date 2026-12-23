/** Display helpers for AI Search (browser-safe) */

export const inr = (n?: number | null) => (n ? '₹' + Math.round(n).toLocaleString('en-IN') : '—')

/** "2026-03-12 06:10" → "06:10" */
export const hhmm = (t: string) => (t && t.length >= 16 ? t.slice(11, 16) : '')

/** Calendar days between two "YYYY-MM-DD…" strings */
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 86_400_000) || 0

/** 325 → "5h 25m" */
export const duration = (min: number) => {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`
}

/** "2026-03-12" → "Thu, 12 Mar" */
export const niceDate = (ymd: string) =>
  ymd ? new Date(ymd.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''

/** 1234 → "1.2k" */
export const compactNum = (n?: number) => (!n ? '' : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n))

export function checkedAgo(iso?: string) {
  if (!iso) return ''
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 90) return 'checked just now'
  const m = Math.round(s / 60)
  return m < 60 ? `checked ${m} min ago` : 'checked over an hour ago'
}

export const tomorrowYmd = () => {
  const now = new Date(Date.now() + 330 * 60_000 + 86_400_000)
  return now.toISOString().slice(0, 10)
}

export const travellersText = (adults: number, children: number) =>
  [`${adults} adult${adults === 1 ? '' : 's'}`, children ? `${children} child${children === 1 ? '' : 'ren'}` : ''].filter(Boolean).join(', ')
