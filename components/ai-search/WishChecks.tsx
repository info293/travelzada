'use client'

/**
 * "Your wishes" scoreboard: every thing they asked for becomes a chip — ✓ met, ~ close (expert can adjust),
 * ✕ missed — plus the animated match ring. Budget and non-stop use the flight they picked, so it updates live.
 */
import { motion, useReducedMotion } from 'framer-motion'
import type { FlightOption, MatchFacts, PackageDetail, TripIntent } from '@/lib/travelSearch/types'
import { MONTH_LONG } from '@/components/tailored-travel/smart/shared'
import { inr } from './format'

export type CheckState = 'yes' | 'near' | 'no'
export interface WishCheck {
  key: string
  icon: string
  label: string
  state: CheckState
  hint: string
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const OCCASION_ICON: Record<string, string> = { honeymoon: '💑', anniversary: '🥂', birthday: '🎂', proposal: '💍', babymoon: '🍼', getaway: '🌅' }
const WISH_ICON: Array<[RegExp, string]> = [
  [/pool|villa/i, '🏊'],
  [/beach|sea|ocean/i, '🏖️'],
  [/snow|ski|gulmarg/i, '❄️'],
  [/spa|massage/i, '💆'],
  [/dinner|candle/i, '🍷'],
  [/snorkel|dive|scuba/i, '🤿'],
  [/resort/i, '🌴'],
  [/houseboat|shikara|lake/i, '🛶'],
  [/trek|hike|adventure/i, '🥾'],
]
const wishIcon = (w: string) => WISH_ICON.find(([re]) => re.test(w))?.[1] || '⭐'

export function buildChecks(opts: {
  intent: TripIntent
  pkg: PackageDetail
  facts?: MatchFacts | null
  total: number | null
  flight: FlightOption | null
}): WishCheck[] {
  const { intent, pkg, facts, total, flight } = opts
  const out: WishCheck[] = []
  out.push({
    key: 'dest',
    icon: '📍',
    label: pkg.destination,
    state: facts?.destinationHit === false ? 'near' : 'yes',
    hint: facts?.destinationHit === false ? 'Closest match to where you asked' : 'Exactly where you want to go',
  })
  const diff = pkg.nights - intent.nights
  out.push({
    key: 'nights',
    icon: '🌙',
    label: `${pkg.nights} nights`,
    state: diff === 0 ? 'yes' : Math.abs(diff) <= 2 ? 'near' : 'no',
    hint: diff === 0 ? 'Just the length you wanted' : `You asked for ${intent.nights} — your expert can ${diff > 0 ? 'shorten' : 'extend'} it`,
  })
  if (facts?.seasonHit != null) {
    const m = MONTH_LONG[Number(intent.departDate.slice(5, 7)) - 1] || 'Your month'
    out.push({ key: 'season', icon: facts.seasonHit ? '☀️' : '🌦️', label: m, state: facts.seasonHit ? 'yes' : 'near', hint: facts.seasonHit ? `A lovely time for ${pkg.destination}` : 'Off-season: better prices, some weather risk' })
  }
  if (intent.occasion && facts?.occasionHit != null) {
    out.push({
      key: 'occasion',
      icon: OCCASION_ICON[intent.occasion] || '🎉',
      label: cap(intent.occasion),
      state: facts.occasionHit ? 'yes' : 'near',
      hint: facts.occasionHit ? `Made for a ${intent.occasion}` : `We’ll add ${intent.occasion} touches`,
    })
  }
  if (intent.hotelStars.length && pkg.stars) {
    const max = Math.max(...intent.hotelStars)
    const hit = intent.hotelStars.includes(pkg.stars) || pkg.stars > max
    out.push({ key: 'stars', icon: '🏨', label: `${pkg.stars}★ stays`, state: hit ? 'yes' : 'near', hint: pkg.stars > max ? 'An upgrade on what you asked!' : hit ? 'The hotel class you wanted' : `You asked for ${intent.hotelStars.join('/')}★ — can be upgraded` })
  }
  for (const w of facts?.wishes || []) {
    out.push({ key: `w:${w.wish}`, icon: wishIcon(w.wish), label: cap(w.wish), state: w.hit ? 'yes' : 'near', hint: w.hit ? 'Part of this trip' : 'Your expert can add it' })
  }
  if (intent.budgetTotal && total) {
    const gap = intent.budgetTotal - total
    out.push({
      key: 'budget',
      icon: '💰',
      label: `Under ${inr(intent.budgetTotal)}`,
      state: gap >= 0 ? 'yes' : -gap <= intent.budgetTotal * 0.1 ? 'near' : 'no',
      hint: gap >= 0 ? `${inr(gap)} under your budget` : `${inr(-gap)} over — try a cheaper flight or fewer nights`,
    })
  }
  if (intent.nonstop && flight) {
    out.push({ key: 'nonstop', icon: '✈️', label: 'Non-stop', state: flight.stops === 0 ? 'yes' : 'near', hint: flight.stops === 0 ? 'Direct flight picked' : 'No direct flight on this date' })
  }
  return out
}

const STATE_CLS: Record<CheckState, string> = {
  yes: 'border-emerald-400/50 bg-emerald-400/15 text-white',
  near: 'border-amber-300/50 bg-amber-300/10 text-white',
  no: 'border-red-400/50 bg-red-400/10 text-white/90',
}
const STATE_MARK: Record<CheckState, { mark: string; cls: string }> = {
  yes: { mark: '✓', cls: 'bg-emerald-500 text-white' },
  near: { mark: '~', cls: 'bg-amber-400 text-[#2A0910]' },
  no: { mark: '✕', cls: 'bg-red-500 text-white' },
}

export function WishChips({ checks }: { checks: WishCheck[] }) {
  const reduce = useReducedMotion()
  return (
    <ul className="flex flex-wrap gap-2">
      {checks.map((c, i) => (
        <motion.li
          key={c.key}
          initial={reduce ? false : { opacity: 0, scale: 0.6, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.5 + i * 0.12, type: 'spring', stiffness: 380, damping: 22 }}
          title={c.hint}
          className={`group relative inline-flex items-center gap-1.5 rounded-full border py-1.5 pl-1.5 pr-3 text-sm font-semibold ${STATE_CLS[c.state]}`}
        >
          <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black ${STATE_MARK[c.state].cls}`}>{STATE_MARK[c.state].mark}</span>
          <span aria-hidden="true">{c.icon}</span>
          {c.label}
          <span className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden w-max max-w-[220px] -translate-x-1/2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 shadow-xl group-hover:block">{c.hint}</span>
        </motion.li>
      ))}
    </ul>
  )
}

export function MatchRing({ pct, size = 112 }: { pct: number; size?: number }) {
  const reduce = useReducedMotion()
  const r = size / 2 - 8
  const c = 2 * Math.PI * r
  const tone = pct >= 85 ? '#34d399' : pct >= 65 ? '#D4AF37' : '#fbbf24'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth="8" fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tone}
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: reduce ? c * (1 - pct / 100) : c }}
          animate={{ strokeDashoffset: c * (1 - pct / 100) }}
          transition={{ duration: 1.2, ease: 'easeOut', delay: 0.2 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-bold leading-none text-white">{pct}%</span>
        <span className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-white/60">match</span>
      </div>
    </div>
  )
}
